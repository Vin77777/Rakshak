import logging
import os
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker, declarative_base
from contextlib import contextmanager
from typing import Generator

from app.config import settings

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SQLITE_DB_PATH = os.path.join(BASE_DIR, "dpsip.db")

SQLALCHEMY_DATABASE_URL = f"sqlite:///{SQLITE_DB_PATH}"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=settings.DEBUG,
)


@event.listens_for(engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db() -> Generator:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


class Neo4jConnection:
    def __init__(self):
        self._driver = None
        self._available = False
        self._initialized = False

    def _ensure_driver(self):
        if self._initialized:
            return
        self._initialized = True
        try:
            import os
            if os.environ.get("RAKSHAK_SKIP_NEO4J", "0") == "1":
                logger.info("Neo4j skipped via RAKSHAK_SKIP_NEO4J=1")
                return
            from neo4j import GraphDatabase
            self._driver = GraphDatabase.driver(
                settings.NEO4J_URI,
                auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD),
                max_connection_lifetime=3600,
                max_connection_pool_size=5,
            )
            self._driver.verify_connectivity()
            self._available = True
            logger.info("Neo4j connected successfully")
        except Exception as e:
            logger.warning("Neo4j not available: %s. Running without graph database.", str(e))
            self._available = False
            self._driver = None

    @property
    def driver(self):
        self._ensure_driver()
        return self._driver

    @property
    def available(self):
        self._ensure_driver()
        return self._available

    def verify_connectivity(self) -> bool:
        self._ensure_driver()
        if not self._available or not self._driver:
            return False
        try:
            self._driver.verify_connectivity()
            return True
        except Exception:
            return False

    def close(self):
        if self._driver:
            try:
                self._driver.close()
            except Exception:
                pass

    @contextmanager
    def get_session(self):
        if not self._available or not self._driver:
            yield None
            return
        session = self._driver.session(database=settings.NEO4J_DATABASE)
        try:
            yield session
        finally:
            session.close()

    def run_query(self, query: str, parameters: dict | None = None) -> list[dict]:
        self._ensure_driver()
        if not self._available or not self._driver:
            return []
        try:
            with self.get_session() as session:
                if session is None:
                    return []
                result = session.run(query, parameters or {})
                return [record.data() for record in result]
        except Exception as e:
            logger.error("Neo4j query failed: %s", str(e))
            return []

    def run_write(self, query: str, parameters: dict | None = None) -> list[dict]:
        self._ensure_driver()
        if not self._available or not self._driver:
            return []
        try:
            with self.get_session() as session:
                if session is None:
                    return []
                result = session.execute_write(
                    lambda tx: tx.run(query, parameters or {}).data()
                )
                return result
        except Exception as e:
            logger.error("Neo4j write failed: %s", str(e))
            return []

    def run_merge(self, query: str, parameters: dict | None = None) -> list[dict]:
        return self.run_write(query, parameters)


neo4j_conn = Neo4jConnection()


def init_db():
    Base.metadata.create_all(bind=engine)
    logger.info("SQLite database initialized at %s", SQLITE_DB_PATH)


def init_neo4j_constraints():
    if not neo4j_conn.available:
        logger.info("Neo4j not available, skipping constraint creation")
        return
    constraints = [
        "CREATE CONSTRAINT IF NOT EXISTS FOR (p:Person) REQUIRE p.id IS UNIQUE",
        "CREATE CONSTRAINT IF NOT EXISTS FOR (a:Account) REQUIRE a.id IS UNIQUE",
        "CREATE CONSTRAINT IF NOT EXISTS FOR (ph:Phone) REQUIRE ph.number IS UNIQUE",
        "CREATE CONSTRAINT IF NOT EXISTS FOR (d:Device) REQUIRE d.fingerprint IS UNIQUE",
        "CREATE CONSTRAINT IF NOT EXISTS FOR (i:Incident) REQUIRE i.id IS UNIQUE",
        "CREATE CONSTRAINT IF NOT EXISTS FOR (t:Transaction) REQUIRE t.id IS UNIQUE",
    ]
    for constraint in constraints:
        try:
            neo4j_conn.run_write(constraint)
        except Exception:
            pass
