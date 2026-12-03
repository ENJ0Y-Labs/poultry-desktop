package com.grantinofarms.poultry.dto;

import java.util.List;

public record SupplierResponse(
        String id, String farmId, String name, String supplierType,
        String phone, List<String> phoneNumbers, String email, String address, String notes, String status
) {}
