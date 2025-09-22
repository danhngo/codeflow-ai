from datetime import datetime
from typing import List, Optional
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from ..models.order import Order, OrderStatus
from ..database import get_database

class OrderRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.database = database
        self.collection = database.orders

    async def create_order(self, order_data: dict) -> str:
        """Create a new order in the database"""
        order_data["createdAt"] = datetime.utcnow()
        order_data["updatedAt"] = datetime.utcnow()

        # Ensure the status is a string, not an enum
        if "status" in order_data and hasattr(order_data["status"], "value"):
            order_data["status"] = order_data["status"].value

        result = await self.collection.insert_one(order_data)
        return str(result.inserted_id)

    async def get_order_by_id(self, order_id: str) -> Optional[dict]:
        """Get an order by its ID"""
        try:
            order = await self.collection.find_one({"_id": ObjectId(order_id)})
            if order:
                order["_id"] = str(order["_id"])
            return order
        except Exception:
            return None

    async def get_orders_by_user(self, user_id: str, limit: int = 50) -> List[dict]:
        """Get all orders for a specific user"""
        cursor = self.collection.find({"userId": user_id}).sort("createdAt", -1).limit(limit)
        orders = []
        async for order in cursor:
            order["_id"] = str(order["_id"])
            orders.append(order)
        return orders

    async def update_order_status(self, order_id: str, status: OrderStatus) -> bool:
        """Update the status of an order"""
        try:
            result = await self.collection.update_one(
                {"_id": ObjectId(order_id)},
                {
                    "$set": {
                        "status": status.value if hasattr(status, 'value') else status,
                        "updatedAt": datetime.utcnow()
                    }
                }
            )
            return result.modified_count > 0
        except Exception:
            return False

    async def get_orders_by_status(self, status: OrderStatus, limit: int = 100) -> List[dict]:
        """Get orders by status"""
        status_value = status.value if hasattr(status, 'value') else status
        cursor = self.collection.find({"status": status_value}).sort("createdAt", -1).limit(limit)
        orders = []
        async for order in cursor:
            order["_id"] = str(order["_id"])
            orders.append(order)
        return orders

    async def get_recent_orders(self, limit: int = 20) -> List[dict]:
        """Get most recent orders"""
        cursor = self.collection.find({}).sort("createdAt", -1).limit(limit)
        orders = []
        async for order in cursor:
            order["_id"] = str(order["_id"])
            orders.append(order)
        return orders

    async def update_payment_intent(self, order_id: str, payment_intent_id: str) -> bool:
        """Update the payment intent ID for an order"""
        try:
            result = await self.collection.update_one(
                {"_id": ObjectId(order_id)},
                {
                    "$set": {
                        "paymentIntentId": payment_intent_id,
                        "updatedAt": datetime.utcnow()
                    }
                }
            )
            return result.modified_count > 0
        except Exception:
            return False