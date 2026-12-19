package com.grantinofarms.poultry.controller;
import com.grantinofarms.poultry.dto.*;
import com.grantinofarms.poultry.service.FeedService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.Map;
@RestController
@RequestMapping("/api/v1/feed")
public class FeedController {
 private final FeedService service;
 public FeedController(FeedService service){this.service=service;}
 @GetMapping("/types") public Map<String,Object> types(){return ok(service.types());}
 @PostMapping("/types") public Map<String,Object> createType(@Valid @RequestBody FeedTypeCreateRequest r){return ok(service.createType(r));}
 @PutMapping("/types/{id}") public Map<String,Object> updateType(@PathVariable String id,@Valid @RequestBody FeedTypeUpdateRequest r){return ok(service.updateProductIdentity(id,r));}
 @PutMapping("/types/{id}/conversion") public Map<String,Object> updateConversion(@PathVariable String id,@RequestBody FeedTypeConversionRequest r){return ok(service.updateConversion(id,r));}
 @PostMapping("/types/{id}/archive") public Map<String,Object> archiveType(@PathVariable String id){return ok(service.archiveType(id));}
 @PostMapping("/opening-balances") public Map<String,Object> openingBalance(@Valid @RequestBody FeedOpeningBalanceRequest r){return ok(service.createOpeningBalance(r));}
 @GetMapping("/types/{feedTypeId}/opening-balances") public Map<String,Object> openingBalances(@PathVariable String feedTypeId){return ok(service.openingBalances(feedTypeId));}
 @PostMapping("/purchases") public Map<String,Object> purchase(@Valid @RequestBody FeedPurchaseRequest r){return ok(service.purchase(r));}
 @PostMapping("/sales") public Map<String,Object> createSale(@Valid @RequestBody FeedSaleRequest r,@RequestHeader("Idempotency-Key") String key){return ok(service.createSale(r,key));}
 @GetMapping("/sales") public Map<String,Object> sales(@RequestParam(required=false) LocalDate asOf){return ok(service.sales(asOf));}
 @PostMapping("/sales/{id}/reverse") public Map<String,Object> reverseSale(@PathVariable String id,@Valid @RequestBody FeedSaleReversalRequest r){return ok(service.reverseSale(id,r));}
 @GetMapping("/purchases") public Map<String,Object> purchaseHistory(){return ok(service.purchaseHistory());}
 @GetMapping("/usage") public Map<String,Object> usageHistory(@RequestParam(required=false) String batchId,@RequestParam(required=false) String feedTypeId,@RequestParam(required=false) LocalDate from,@RequestParam(required=false) LocalDate to,@RequestParam(defaultValue="20") int limit,@RequestParam(defaultValue="0") int offset){return ok(service.usageHistory(batchId,feedTypeId,from,to,limit,offset));}
 @GetMapping("/inventory") public Map<String,Object> inventory(@RequestParam(required=false) LocalDate asOf){return ok(service.inventory(asOf));}
 @PostMapping("/batches/{batchId}/usage") public Map<String,Object> use(@PathVariable String batchId,@Valid @RequestBody FeedUsageRequest r){return ok(service.use(batchId,r));}
 @GetMapping("/batches/{batchId}/cost") public Map<String,Object> batchCost(@PathVariable String batchId,@RequestParam(required=false) LocalDate asOf){return ok(service.batchCost(batchId,asOf));}
 private Map<String,Object> ok(Object data){return Map.of("ok",true,"data",data);}
}