from datetime import datetime, timedelta
from typing import Optional
from pydantic import BaseModel, Field

class StockReservation(BaseModel):
    user_id: str = Field(..., alias="userId")
    session_id: str = Field(..., alias="sessionId")
    product_id: str = Field(..., alias="productId")
    quantity: int
    reserved_at: datetime = Field(default_factory=datetime.utcnow, alias="reservedAt")
    expires_at: datetime = Field(..., alias="expiresAt")

    class Config:
        populate_by_name = True
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }

    @classmethod
    def create_reservation(
        cls,
        user_id: str,
        session_id: str,
        product_id: str,
        quantity: int,
        timeout_minutes: int = 10
    ) -> 'StockReservation':
        now = datetime.utcnow()
        expires_at = now + timedelta(minutes=timeout_minutes)

        return cls(
            userId=user_id,
            sessionId=session_id,
            productId=product_id,
            quantity=quantity,
            reservedAt=now,
            expiresAt=expires_at
        )

class ReservationRequest(BaseModel):
    product_id: str = Field(..., alias="productId")
    quantity: int
    session_id: str = Field(..., alias="sessionId")

    class Config:
        populate_by_name = True