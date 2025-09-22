from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorDatabase
from typing import List, Dict
import uvicorn
import os

from .database import connect_to_mongo, close_mongo_connection, get_database
from .repositories.order_repository import OrderRepository
from .models.order import OrderStatus, Order

app = FastAPI(title="Checkout Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory storage for reservations (temporary - could also be moved to MongoDB)
reservations_db = {}

@app.on_event("startup")
async def startup_event():
    """Initialize database connection on startup"""
    await connect_to_mongo()

@app.on_event("shutdown")
async def shutdown_event():
    """Close database connection on shutdown"""
    await close_mongo_connection()

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "checkout",
        "database": "mongodb"
    }

@app.post("/checkout/initiate")
async def initiate_checkout(request: Dict):
    """Initiate checkout process and reserve stock"""
    try:
        # Mock stock reservation
        session_id = request.get("sessionId", "default-session")
        items = request.get("items", [])

        reservation_id = f"res_{len(reservations_db)}"
        reservations_db[reservation_id] = {
            "sessionId": session_id,
            "items": items,
            "status": "reserved"
        }

        return {
            "reservationId": reservation_id,
            "status": "reserved",
            "expiresIn": 600  # 10 minutes
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/checkout/complete")
async def complete_checkout(
    request: Dict,
    database: AsyncIOMotorDatabase = Depends(get_database)
):
    """Complete checkout after payment confirmation"""
    try:
        order_repo = OrderRepository(database)

        # Prepare order data
        order_data = {
            "userId": request.get("userId", "anonymous"),
            "items": request.get("items", []),
            "totalAmount": request.get("totalAmount", 0),
            "currency": request.get("currency", "USD"),
            "status": OrderStatus.CONFIRMED.value,
            "paymentIntentId": request.get("paymentIntentId"),
            "fulfillmentMethod": request.get("fulfillmentMethod", "pickup"),
            "fulfillmentDetails": request.get("fulfillmentDetails", {}),
            "language": request.get("language", "en")
        }

        order_id = await order_repo.create_order(order_data)
        return {"orderId": order_id, "status": "confirmed"}

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/orders/{user_id}")
async def get_user_orders(
    user_id: str,
    database: AsyncIOMotorDatabase = Depends(get_database)
):
    """Get orders for a specific user"""
    try:
        order_repo = OrderRepository(database)
        orders = await order_repo.get_orders_by_user(user_id)
        return {"orders": orders}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/orders")
async def get_recent_orders(
    database: AsyncIOMotorDatabase = Depends(get_database),
    limit: int = 20
):
    """Get recent orders (for admin dashboard)"""
    try:
        order_repo = OrderRepository(database)
        orders = await order_repo.get_recent_orders(limit)
        return {"orders": orders}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/orders/{order_id}/status")
async def update_order_status(
    order_id: str,
    request: Dict,
    database: AsyncIOMotorDatabase = Depends(get_database)
):
    """Update order status"""
    try:
        order_repo = OrderRepository(database)
        new_status = OrderStatus(request.get("status"))

        updated = await order_repo.update_order_status(order_id, new_status)
        if updated:
            return {"success": True, "message": "Order status updated"}
        else:
            raise HTTPException(status_code=404, detail="Order not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)