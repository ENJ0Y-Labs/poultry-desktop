package com.grantinofarms.poultry.repository;

import com.grantinofarms.poultry.dto.SupplierResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.UUID;

@Repository
public class SupplierRepository {
    private final JdbcTemplate jdbc;
    public SupplierRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}

    public List<SupplierResponse> findAll(String farmId){
        List<SupplierRow> rows=jdbc.query("""
                SELECT id,farm_id,name,supplier_type,phone,email,address,notes,status
                FROM suppliers WHERE farm_id=? ORDER BY name
                """,(rs,n)->new SupplierRow(rs.getString("id"),rs.getString("farm_id"),rs.getString("name"),
                rs.getString("supplier_type"),rs.getString("phone"),rs.getString("email"),
                rs.getString("address"),rs.getString("notes"),rs.getString("status")),farmId);
        return rows.stream().map(this::response).toList();
    }

    public SupplierResponse find(String farmId,String id){
        return jdbc.query("""
                SELECT id,farm_id,name,supplier_type,phone,email,address,notes,status
                FROM suppliers WHERE farm_id=? AND id=?
                """,(rs,n)->new SupplierRow(rs.getString("id"),rs.getString("farm_id"),rs.getString("name"),
                rs.getString("supplier_type"),rs.getString("phone"),rs.getString("email"),
                rs.getString("address"),rs.getString("notes"),rs.getString("status")),farmId,id)
                .stream().findFirst().map(this::response).orElse(null);
    }

    private SupplierResponse response(SupplierRow row) {
        List<String> numbers = jdbc.query("""
                SELECT phone_number FROM supplier_phone_numbers
                WHERE supplier_id=? ORDER BY position
                """,(rs,n)->rs.getString("phone_number"),row.id());
        if (numbers.isEmpty() && row.legacyPhone() != null && !row.legacyPhone().isBlank()) {
            numbers = List.of(row.legacyPhone());
        }
        String primaryPhone = numbers.isEmpty() ? null : numbers.get(0);
        return new SupplierResponse(row.id(),row.farmId(),row.name(),row.type(),primaryPhone,numbers,
                row.email(),row.address(),row.notes(),row.status());
    }

    private record SupplierRow(String id,String farmId,String name,String type,String legacyPhone,
                               String email,String address,String notes,String status) {}

    public void insert(String id,String farmId,String name,String phone,String email,String address,String notes,String now){
        jdbc.update("""
                INSERT INTO suppliers(id,farm_id,name,supplier_type,phone,email,address,notes,status,created_at,updated_at)
                VALUES(?,?,?,?,?,?,?,?,?,?,?)
                """,id,farmId,name,"SUPPLIER",phone,email,address,notes,"ACTIVE",now,now);
    }

    public void update(String id,String farmId,String name,String phone,String email,String address,String notes,String status,String now){
        jdbc.update("""
                UPDATE suppliers SET name=?,phone=?,email=?,address=?,notes=?,status=?,updated_at=?
                WHERE id=? AND farm_id=?
                """,name,phone,email,address,notes,status,now,id,farmId);
    }

    public void replacePhoneNumbers(String supplierId,List<String> phoneNumbers,String now) {
        jdbc.update("DELETE FROM supplier_phone_numbers WHERE supplier_id=?",supplierId);
        for (int index=0; index<phoneNumbers.size(); index++) {
            jdbc.update("""
                    INSERT INTO supplier_phone_numbers(id,supplier_id,phone_number,position,created_at)
                    VALUES(?,?,?,?,?)
                    """,UUID.randomUUID().toString(),supplierId,phoneNumbers.get(index),index,now);
        }
    }
}
