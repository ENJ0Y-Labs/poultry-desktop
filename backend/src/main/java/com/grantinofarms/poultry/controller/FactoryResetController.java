package com.grantinofarms.poultry.controller;

import com.grantinofarms.poultry.service.AuthService;
import com.grantinofarms.poultry.service.FactoryResetService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/factory-reset")
public class FactoryResetController {
    private final FactoryResetService service;

    public FactoryResetController(FactoryResetService service) {
        this.service = service;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of("ok", true, "data", service.status());
    }

    @PutMapping("/pin")
    public Map<String, Object> enrollPin(@RequestBody Map<String, String> body) {
        return Map.of("ok", true, "data", service.enrollPin(body.get("password"), body.get("pin")));
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> reset(@RequestBody Map<String, String> body,
                                                       HttpServletResponse response) {
        Map<String, Object> result = service.reset(
                body.get("password"), body.get("pin"), body.get("confirmation"));
        response.addHeader("Set-Cookie", AuthService.COOKIE
                + "=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax");
        return ResponseEntity.ok(Map.of("ok", true, "data", result));
    }
}
