import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Header, Request, Response, Cookie
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field, field_validator

from jose import JWTError, jwt
from sqlalchemy.exc import IntegrityError

from app.config import settings
from app.database import get_db
from app.models.user import CitizenUser
from app.models.token_blacklist import TokenBlacklist

router = APIRouter(prefix="/auth", tags=["auth"])
limiter = Limiter(key_func=get_remote_address)

JWT_ALGORITHM = "HS256"
JWT_ACCESS_EXPIRY_HOURS = 24
JWT_REFRESH_EXPIRY_DAYS = 7

COOKIE_SECURE = not settings.DEBUG
COOKIE_SAMESITE = "lax"


def create_token(user_id: str, token_type: str = "access") -> dict:
    now = datetime.now(timezone.utc)
    if token_type == "access":
        expire = now + timedelta(hours=JWT_ACCESS_EXPIRY_HOURS)
    else:
        expire = now + timedelta(days=JWT_REFRESH_EXPIRY_DAYS)
    jti = str(uuid.uuid4())
    payload = {
        "sub": user_id,
        "exp": expire,
        "iat": now,
        "jti": jti,
        "type": token_type,
    }
    token_str = jwt.encode(payload, settings.effective_secret_key, algorithm=JWT_ALGORITHM)
    return {"token": token_str, "jti": jti, "expires_at": expire}


def decode_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, settings.effective_secret_key, algorithms=[JWT_ALGORITHM])
        return payload
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


def _is_token_blacklisted(jti: str, db: Session) -> bool:
    return db.query(TokenBlacklist).filter(TokenBlacklist.jti == jti).first() is not None


def _extract_token_from_cookie(request: Request, cookie_name: str = "access_token") -> str | None:
    cookie_val = request.cookies.get(cookie_name)
    if cookie_val:
        return cookie_val
    return None


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
    authorization: str | None = Header(None),
) -> CitizenUser:
    token = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1]
    if not token:
        token = _extract_token_from_cookie(request, "access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = decode_token(token)
    user_id = payload.get("sub")
    jti = payload.get("jti")
    if user_id is None:
        raise HTTPException(status_code=401, detail="Invalid token")
    if jti and _is_token_blacklisted(jti, db):
        raise HTTPException(status_code=401, detail="Token has been revoked")
    user = db.query(CitizenUser).filter(CitizenUser.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")
    if user.is_blocked:
        raise HTTPException(status_code=403, detail="Account is blocked")
    return user


def _set_auth_cookies(response: JSONResponse, access_data: dict, refresh_data: dict | None = None):
    response.set_cookie(
        key="access_token",
        value=access_data["token"],
        httponly=True,
        secure=COOKIE_SECURE,
        samesite=COOKIE_SAMESITE,
        max_age=JWT_ACCESS_EXPIRY_HOURS * 3600,
        path="/",
    )
    if refresh_data:
        response.set_cookie(
            key="refresh_token",
            value=refresh_data["token"],
            httponly=True,
            secure=COOKIE_SECURE,
            samesite=COOKIE_SAMESITE,
            max_age=JWT_REFRESH_EXPIRY_DAYS * 86400,
            path="/",
        )


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=200)
    phone_number: str = Field(..., min_length=10, max_length=15, pattern=r"^\+?[0-9]{10,15}$")
    email: str | None = None
    password: str = Field(..., min_length=8, max_length=128)
    state: str | None = None
    district: str | None = None


class LoginRequest(BaseModel):
    phone_number: str = Field(..., min_length=10, max_length=15)
    password: str = Field(..., min_length=1, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=128)


class UserResponse(BaseModel):
    id: str
    full_name: str
    phone_number: str
    email: str | None
    role: str
    state: str | None
    district: str | None
    is_active: bool
    created_at: str | None
    last_login_at: str | None

    class Config:
        from_attributes = True


def user_to_response(user: CitizenUser) -> dict:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "phone_number": user.phone_number,
        "email": user.email,
        "role": user.role,
        "state": user.state,
        "district": user.district,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
    }


@router.post("/register")
@limiter.limit("3/minute")
def register(request: Request, payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(CitizenUser).filter(CitizenUser.phone_number == payload.phone_number).first()
    if existing:
        raise HTTPException(status_code=400, detail="Phone number already registered")

    from passlib.context import CryptContext
    pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
    hashed = pwd_ctx.hash(payload.password)
    user = CitizenUser(
        id=str(uuid.uuid4()),
        full_name=payload.full_name,
        phone_number=payload.phone_number,
        email=payload.email,
        password_hash=hashed,
        state=payload.state,
        district=payload.district,
        role="citizen",
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Phone number already registered")
    db.refresh(user)

    token_data = create_token(user.id)
    response = JSONResponse(
        content={"token": token_data["token"], "token_type": "bearer", "user": user_to_response(user)}
    )
    _set_auth_cookies(response, token_data)
    return response


@router.post("/login")
@limiter.limit("5/minute")
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(CitizenUser).filter(CitizenUser.phone_number == payload.phone_number).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid phone number or password")

    from passlib.context import CryptContext
    pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
    if not pwd_ctx.verify(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid phone number or password")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    if user.is_blocked:
        raise HTTPException(status_code=403, detail="Account is blocked")

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)

    access_data = create_token(user.id, "access")
    refresh_data = create_token(user.id, "refresh")
    response = JSONResponse(content={
        "token": access_data["token"],
        "refresh_token": refresh_data["token"],
        "token_type": "bearer",
        "user": user_to_response(user),
    })
    _set_auth_cookies(response, access_data, refresh_data)
    return response


@router.get("/me")
def get_me(current_user: CitizenUser = Depends(get_current_user)):
    return {"user": user_to_response(current_user)}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: CitizenUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from passlib.context import CryptContext
    pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
    if not pwd_ctx.verify(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")

    current_user.password_hash = pwd_ctx.hash(payload.new_password)
    current_user.updated_at = datetime.now(timezone.utc)
    db.commit()

    return {"message": "Password changed successfully"}


@router.post("/refresh")
def refresh_token(request: Request, db: Session = Depends(get_db)):
    token = _extract_token_from_cookie(request, "refresh_token")
    if not token:
        raise HTTPException(status_code=401, detail="No refresh token found")
    payload = decode_token(token)
    if payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    jti = payload.get("jti")
    if jti and _is_token_blacklisted(jti, db):
        raise HTTPException(status_code=401, detail="Refresh token has been revoked")
    user_id = payload.get("sub")
    user = db.query(CitizenUser).filter(CitizenUser.id == user_id).first()
    if not user or not user.is_active or user.is_blocked:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    token_data = create_token(user.id, "access")
    response = JSONResponse(content={"token": token_data["token"], "token_type": "bearer"})
    _set_auth_cookies(response, token_data)
    return response


class LogoutRequest(BaseModel):
    token: str | None = None


@router.post("/logout")
def logout(
    request: Request,
    payload: LogoutRequest,
    db: Session = Depends(get_db),
):
    token = payload.token
    if not token:
        token = _extract_token_from_cookie(request, "access_token")
    if not token:
        response = JSONResponse(content={"message": "Logged out"})
        response.delete_cookie("access_token", path="/")
        response.delete_cookie("refresh_token", path="/")
        return response

    try:
        token_data = decode_token(token)
    except HTTPException:
        response = JSONResponse(content={"message": "Logged out"})
        response.delete_cookie("access_token", path="/")
        response.delete_cookie("refresh_token", path="/")
        return response

    jti = token_data.get("jti")
    user_id = token_data.get("sub")
    token_type = token_data.get("type", "access")

    if jti and user_id:
        existing = db.query(TokenBlacklist).filter(TokenBlacklist.jti == jti).first()
        if not existing:
            exp_ts = token_data.get("exp")
            expires_at = None
            if exp_ts:
                try:
                    expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc)
                except Exception:
                    pass
            entry = TokenBlacklist(
                id=str(uuid.uuid4()),
                jti=jti,
                user_id=user_id,
                token_type=token_type,
                expires_at=expires_at,
            )
            db.add(entry)
            db.commit()

    response = JSONResponse(content={"message": "Token revoked successfully"})
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return response


@router.post("/logout-all")
def logout_all(
    current_user: CitizenUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    count = db.query(TokenBlacklist).filter(TokenBlacklist.user_id == current_user.id).delete()
    db.commit()
    response = JSONResponse(content={"message": f"Cleared {count} blacklisted tokens for user"})
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return response
