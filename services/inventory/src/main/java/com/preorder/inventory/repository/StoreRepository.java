package com.preorder.inventory.repository;

import com.preorder.inventory.model.Store;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface StoreRepository extends MongoRepository<Store, String> {

    @Query("{'isActive': true}")
    List<Store> findAllActive();

    @Query("{'address.city': ?0}")
    List<Store> findByCity(String city);

    @Query("{'address.state': ?0}")
    List<Store> findByState(String state);
}