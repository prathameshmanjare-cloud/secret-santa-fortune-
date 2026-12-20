"""Pure allocation logic (no DB): CSPRNG derangement + rule validation."""
import secrets
from dataclasses import dataclass

MAX_ATTEMPTS = 2000


@dataclass
class Check:
    rule: str
    passed: bool


def secure_shuffle(items: list) -> None:
    """Fisher-Yates using the OS CSPRNG."""
    for i in range(len(items) - 1, 0, -1):
        j = secrets.randbelow(i + 1)
        items[i], items[j] = items[j], items[i]


def _sattolo(items: list[int]) -> dict[int, int]:
    """Single-cycle permutation: always a derangement. Used only as a never-expected fallback."""
    perm = items[:]
    for i in range(len(perm) - 1, 0, -1):
        j = secrets.randbelow(i)
        perm[i], perm[j] = perm[j], perm[i]
    return dict(zip(items, perm))


def generate_derangement(participants: list[int]) -> dict[int, int]:
    """Return {giver: recipient}. Uniform over derangements via shuffle + rejection."""
    if len(set(participants)) != len(participants):
        raise ValueError("participants must be unique")
    if len(participants) < 2:
        raise ValueError("at least two participants are required")
    for _ in range(MAX_ATTEMPTS):
        perm = participants[:]
        secure_shuffle(perm)
        if all(g != r for g, r in zip(participants, perm)):
            return dict(zip(participants, perm))
    return _sattolo(participants)


def validate_allocation(participants: list[int], mapping: dict[int, int]) -> list[Check]:
    people = set(participants)
    givers = list(mapping.keys())
    recipients = list(mapping.values())
    return [
        Check("At least two participants", len(participants) >= 2),
        Check("Every participant gives to exactly one recipient", len(givers) == len(set(givers)) and set(givers) == people),
        Check("Nobody is assigned themselves", all(g != r for g, r in mapping.items())),
        Check("No recipient is assigned twice", len(recipients) == len(set(recipients))),
        Check("Every participant receives exactly once", set(recipients) == people and len(recipients) == len(people)),
    ]


def is_valid(participants: list[int], mapping: dict[int, int]) -> bool:
    return all(c.passed for c in validate_allocation(participants, mapping))
