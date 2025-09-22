package com.preorder.inventory.controller;

import com.preorder.inventory.model.Product;
import com.preorder.inventory.service.ProductService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/inventory")
public class ProductController {

    @Autowired
    private ProductService productService;

    @GetMapping("/products")
    public ResponseEntity<Map<String, Object>> getProducts() {
        List<Product> products = productService.getAllActiveProducts();
        return ResponseEntity.ok(Map.of("products", products));
    }

    @GetMapping("/products/{id}")
    public ResponseEntity<Map<String, Object>> getProduct(@PathVariable String id) {
        Optional<Product> product = productService.getProductById(id);
        if (product.isPresent()) {
            return ResponseEntity.ok(Map.of("product", product.get()));
        } else {
            return ResponseEntity.notFound().build();
        }
    }

    @PostMapping("/reserve")
    public ResponseEntity<Map<String, Object>> reserveStock(@RequestBody Map<String, Object> request) {
        String productId = (String) request.get("productId");
        Integer quantity = (Integer) request.get("quantity");

        if (productId == null || quantity == null || quantity <= 0) {
            return ResponseEntity.badRequest()
                .body(Map.of("success", false, "error", "Invalid request parameters"));
        }

        Optional<Product> product = productService.getProductById(productId);
        if (product.isEmpty()) {
            return ResponseEntity.notFound()
                .body(Map.of("success", false, "error", "Product not found"));
        }

        Product prod = product.get();
        if (prod.getStock() < quantity) {
            return ResponseEntity.badRequest()
                .body(Map.of("success", false, "error", "Insufficient stock",
                          "availableStock", prod.getStock()));
        }

        boolean reserved = productService.reserveStock(productId, quantity);
        if (reserved) {
            return ResponseEntity.ok(Map.of("success", true, "reserved", quantity));
        } else {
            return ResponseEntity.internalServerError()
                .body(Map.of("success", false, "error", "Failed to reserve stock"));
        }
    }

    @PostMapping("/products/{id}/update-stock")
    public ResponseEntity<Map<String, Object>> updateStock(
            @PathVariable String id,
            @RequestBody Map<String, Integer> request) {
        Integer newStock = request.get("stock");
        if (newStock == null || newStock < 0) {
            return ResponseEntity.badRequest()
                .body(Map.of("success", false, "error", "Invalid stock value"));
        }

        boolean updated = productService.updateStock(id, newStock);
        if (updated) {
            return ResponseEntity.ok(Map.of("success", true, "message", "Stock updated"));
        } else {
            return ResponseEntity.notFound()
                .body(Map.of("success", false, "error", "Product not found"));
        }
    }
}