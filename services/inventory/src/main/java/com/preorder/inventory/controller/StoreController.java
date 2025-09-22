package com.preorder.inventory.controller;

import com.preorder.inventory.model.Store;
import com.preorder.inventory.repository.StoreRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/inventory")
public class StoreController {

    @Autowired
    private StoreRepository storeRepository;

    @GetMapping("/stores")
    public ResponseEntity<Map<String, Object>> getStores() {
        List<Store> stores = storeRepository.findAllActive();
        return ResponseEntity.ok(Map.of("stores", stores));
    }

    @GetMapping("/stores/{id}")
    public ResponseEntity<Map<String, Object>> getStore(@PathVariable String id) {
        return storeRepository.findById(id)
            .map(store -> ResponseEntity.ok(Map.of("store", store)))
            .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/stores/search")
    public ResponseEntity<Map<String, Object>> searchStores(
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String state) {

        List<Store> stores;
        if (city != null) {
            stores = storeRepository.findByCity(city);
        } else if (state != null) {
            stores = storeRepository.findByState(state);
        } else {
            stores = storeRepository.findAllActive();
        }

        return ResponseEntity.ok(Map.of("stores", stores));
    }
}