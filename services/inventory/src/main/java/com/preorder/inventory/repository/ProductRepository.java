package com.preorder.inventory.repository;

import com.preorder.inventory.model.Product;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProductRepository extends MongoRepository<Product, String> {

    @Query("{'isActive': true}")
    List<Product> findAllActive();

    @Query("{'isActive': true, 'stock': {$gt: 0}}")
    List<Product> findAllActiveWithStock();

    @Query("{'name': {$regex: ?0, $options: 'i'}}")
    List<Product> findByNameContaining(String name);

    @Query("{'category': ?0, 'isActive': true}")
    List<Product> findByCategory(String category);

    @Query("{'stock': {$gte: ?0}}")
    List<Product> findByMinimumStock(int minimumStock);
}