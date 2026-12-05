"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { QuantityControl } from "@/components/ui/QuantityControl";
import { AddToCartButton } from "@/components/shop/AddToCartButton";
import { formatPrice, formatPriceWithoutVat } from "@/lib/utils";
import { useVatRate } from "@/providers/vat-rate-provider";
import type { Product, ProductVariant } from "@/types/product";
import { ProductCalculation } from "@/components/shop/ProductCalculation";
import { pickVariant } from "@/lib/item-id";
import { Truck } from "lucide-react";

/** Delivery promise shown next to the price for in-stock variants. */
const DELIVERY_PROMISE = "Doručení do 3 pracovních dnů";

interface ProductVariantSectionProps {
  product: Product;
  /** Normalised volume from `?objem=` (e.g. "1000ml"); falls back to the default variant. */
  initialVolume?: string;
}

function getMaxVariant(variants: ProductVariant[]): ProductVariant | undefined {
  return variants
    .filter((v) => typeof v.price === "number" && v.price > 0)
    .sort((a, b) => (b.price ?? 0) - (a.price ?? 0))[0];
}

function StockBadge({ inStock }: { inStock: boolean }) {
  return inStock ? (
    <span className="inline-block px-4 py-1.5 rounded-full text-sm font-semibold bg-green-soft text-green-text">
      Skladem
    </span>
  ) : (
    <span className="inline-block px-4 py-1.5 rounded-full text-sm font-semibold bg-coral text-coral-text">
      Vyprodáno
    </span>
  );
}

export function ProductVariantSection({ product, initialVolume }: ProductVariantSectionProps) {
  const vatRate = useVatRate();
  const variants = product.variants ?? [];
  const hasVariants = variants.length > 0;
  const hasCalculation = product.calculation && product.calculation.length > 0;

  const defaultVariant = hasVariants
    ? pickVariant(variants, initialVolume) ?? getMaxVariant(variants)
    : undefined;
  const [selectedVariant, setSelectedVariant] = useState<
    ProductVariant | undefined
  >(defaultVariant);
  const [quantity, setQuantity] = useState(1);

  const displayPrice = selectedVariant?.price ?? product.price;
  const isOutOfStock = selectedVariant?.inStock === false;

  function handleVariantChange(variantId: string) {
    const v = variants.find((v) => String(v.id) === variantId);
    setSelectedVariant(v);
    setQuantity(1);
  }

  return (
    <>
      {hasVariants && (
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted-foreground">
            Vyberte objem
          </label>
          <div className="flex items-center gap-4">
            <Select
              value={selectedVariant ? String(selectedVariant.id) : undefined}
              onValueChange={handleVariantChange}
            >
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Vyberte objem" />
              </SelectTrigger>
              <SelectContent>
                {variants.map((v) => (
                  <SelectItem key={v.id} value={String(v.id)}>
                    {v.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div>
              <span className="text-2xl font-bold text-coral">
                {formatPrice(displayPrice)}
              </span>
              <p className="text-sm text-muted-foreground">
                {formatPriceWithoutVat(displayPrice, vatRate)} bez DPH
              </p>
            </div>
          </div>
        </div>
      )}

      {!hasVariants && (
        <div>
          <span className="text-2xl font-bold text-coral">
            {formatPrice(displayPrice)}
          </span>
          <p className="text-sm text-muted-foreground">
            {formatPriceWithoutVat(displayPrice, vatRate)} bez DPH
          </p>
        </div>
      )}

      {hasVariants && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <StockBadge inStock={!isOutOfStock} />
          {!isOutOfStock && (
            <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
              <Truck className="size-4 shrink-0" aria-hidden="true" />
              {DELIVERY_PROMISE}
            </span>
          )}
        </div>
      )}

      <Separator />

      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <QuantityControl
            value={quantity}
            onDecrement={() => setQuantity((q) => Math.max(1, q - 1))}
            onIncrement={() => setQuantity((q) => q + 1)}
            min={1}
            size="lg"
            bordered
            disabled={isOutOfStock}
          />
          <div className="flex-1">
            <AddToCartButton
              product={product}
              variant={selectedVariant}
              quantity={quantity}
              disabled={isOutOfStock}
            />
          </div>
        </div>
      </div>
      {hasCalculation && (
        <div className="mt-10 mb-8 md:mb-12">
        <div className="mb-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 gap-4 md:gap-6">
            {product.calculation!.map((calc, i) => (
              <ProductCalculation key={calc.id} calculation={calc} index={i} />
            ))}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">Z 1 litru při doporučeném ředění</p>
      </div>
      )}
    </>
  );
}
