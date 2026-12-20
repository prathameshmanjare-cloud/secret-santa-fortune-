from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_event, require_admin
from app.models import Event, User
from app.schemas.admin import GenerateIn, ReassignIn
from app.services import draw_service

router = APIRouter(prefix="/admin/draw", tags=["Admin - draw"], dependencies=[Depends(require_admin)])

# NOTE: none of these responses contain who is paired with whom.


@router.get("/status")
def draw_status(event: Event = Depends(current_event), db: Session = Depends(get_db)):
    return draw_service.status(db, event)


@router.post("/generate")
def generate(body: GenerateIn | None = None, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    result = draw_service.generate(db, event, admin, bool(body and body.confirm_regenerate))
    return {**result, "message": f"Draw generated for {result['participants']} participants and validated. Review, then lock it."}


@router.post("/lock")
def lock(admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    draw_service.lock(db, event, admin)
    return {"message": "Allocation locked. Members cannot see recipients until you enable the reveal."}


@router.post("/reveal")
def reveal(admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    n = draw_service.reveal(db, event, admin)
    return {"message": f"Reveal enabled. {n} members were notified.", "notified": n}


@router.post("/reassign")
def reassign(body: ReassignIn, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """Exceptional workflow. Send dry_run=true first to see consequences, then confirm."""
    return draw_service.reassign(db, event, admin, body.remove_user_ids, body.reason, body.confirm, body.confirmation_text, body.dry_run)


class LiveResultIn(BaseModel):
    correct: bool


@router.get("/live-reveal/members")
def live_members(event: Event = Depends(current_event), db: Session = Depends(get_db)):
    return draw_service.live_reveal_members(db, event)


@router.post("/live-reveal/{recipient_id}/start")
def live_start(recipient_id: int, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """In-room reveal: returns the Santa's photos only (never a name)."""
    return draw_service.live_reveal_start(db, event, admin, recipient_id)


@router.post("/live-reveal/{recipient_id}/result", status_code=204)
def live_result(recipient_id: int, body: LiveResultIn, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    draw_service.live_reveal_result(db, event, admin, recipient_id, body.correct)
