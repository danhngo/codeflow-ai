from datetime import datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from enum import Enum

class OrderStatus(str, Enum):
    PENDING = "pending"
    CONFIRMED = "confirmed"
    COMPLETED = "completed"
    CANCELLED = "cancelled"

class FulfillmentMethod(str, Enum):
    PICKUP = "pickup"
    DELIVERY = "delivery"

class OrderItem(BaseModel):
    product_id: str = Field(..., alias="productId")
    quantity: int
    price_at_time: float = Field(..., alias="priceAtTime")
    currency: str
    product_name: str = Field(..., alias="productName")

    class Config:
        populate_by_name = True

class Address(BaseModel):
    street: str
    city: str
    state: str
    zip_code: str = Field(..., alias="zipCode")
    country: str

    class Config:
        populate_by_name = True

class FulfillmentDetails(BaseModel):
    store_id: Optional[str] = Field(None, alias="storeId")
    store_name: Optional[str] = Field(None, alias="storeName")
    address: Optional[Address] = None

    class Config:
        populate_by_name = True

class Order(BaseModel):
    id: Optional[str] = Field(None, alias="_id")
    user_id: str = Field(..., alias="userId")
    status: OrderStatus
    items: List[OrderItem]
    fulfillment_method: FulfillmentMethod = Field(..., alias="fulfillmentMethod")
    fulfillment_details: FulfillmentDetails = Field(..., alias="fulfillmentDetails")
    total_amount: float = Field(..., alias="totalAmount")
    currency: str
    payment_intent_id: Optional[str] = Field(None, alias="paymentIntentId")
    created_at: datetime = Field(default_factory=datetime.utcnow, alias="createdAt")
    updated_at: datetime = Field(default_factory=datetime.utcnow, alias="updatedAt")
    language: str

    class Config:
        populate_by_name = True
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }

class CreateOrderRequest(BaseModel):
    items: List[Dict[str, Any]]
    fulfillment_method: FulfillmentMethod = Field(..., alias="fulfillmentMethod")
    fulfillment_details: FulfillmentDetails = Field(..., alias="fulfillmentDetails")
    language: str

    class Config:
        populate_by_name = True