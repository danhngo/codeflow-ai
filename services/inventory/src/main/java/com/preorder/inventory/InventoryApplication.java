package com.preorder.inventory;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.mongodb.repository.config.EnableMongoRepositories;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@SpringBootApplication
@EnableMongoRepositories
@RestController
@CrossOrigin(origins = "*")
public class InventoryApplication {

    @GetMapping("/health")
    public Map<String, Object> healthCheck() {
        return Map.of(
            "status", "healthy",
            "service", "inventory",
            "database", "mongodb"
        );
    }

    public static void main(String[] args) {
        SpringApplication.run(InventoryApplication.class, args);
    }
}