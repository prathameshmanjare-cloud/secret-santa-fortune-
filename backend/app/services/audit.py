from sqlalchemy.orm import Session

from app.models import AuditLog, User


def audit(db: Session, admin: User | None, action: str, entity_type: str, entity_id: object = None, meta: dict | None = None) -> None:
    """Add an audit row to the current transaction (caller commits).

    Never put allocation pairings or OTPs in `meta`.
    """
    db.add(AuditLog(
        admin_user_id=admin.id if admin else None, action=action, entity_type=entity_type,
        entity_id=None if entity_id is None else str(entity_id), meta=meta or {},
    ))
