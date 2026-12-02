ALTER TABLE "equipment_item" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "equipment_item_rental" ADD COLUMN "price" integer;--> statement-breakpoint
-- Rentals registered before this column existed keep the item's current price.
UPDATE "equipment_item_rental" AS r SET "price" = i."price" FROM "equipment_item" AS i WHERE i."id" = r."item_id" AND r."price" IS NULL;
