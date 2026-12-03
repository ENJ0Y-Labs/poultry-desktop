package com.grantinofarms.poultry.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public record SupplierUpdateRequest(
        @NotBlank @Size(max = 160) String name,
        @Size(max = 40) String phone,
        @Email @Size(max = 160) String email,
        @Size(max = 240) String address,
        @Size(max = 1000) String notes,
        @Size(max=10) List<@NotBlank @Size(max=40) String> phoneNumbers
) {
    public SupplierUpdateRequest(String name, String phone, String email, String address, String notes) {
        this(name, phone, email, address, notes, null);
    }
}
