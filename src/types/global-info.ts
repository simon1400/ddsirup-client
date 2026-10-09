export interface GlobalInfo {
  companyName: string;
  ico?: string;
  dic?: string;
  email?: string;
  phone?: string;
  phoneHours?: string;
  street?: string;
  city?: string;
  copyright?: string;
  invoicePrefix?: string;
  invoiceNextNumber?: number;
  invoiceYear?: number;
  vatRate?: number;
  gtmId?: string;
  comgateTestMode?: boolean;
  messengerTestMode?: boolean;
  orderFromEmail?: string;
  contactFromEmail?: string;
  claimsEmail?: string;
  /** ── Product feeds (Heureka / Zboží.cz) ── */
  feedBrand?: string;
  feedHeurekaCategory?: string;
  feedZboziCategory?: string;
  /** Dispatch time in days; 0 = skladem */
  feedDeliveryDays?: number;
  /** Carrier id from the Heureka/Zboží DELIVERY_ID list, e.g. MESSENGER */
  feedDeliveryId?: string;
  /** Delivery price incl. VAT (prepaid) */
  feedDeliveryPrice?: number;
  /** Delivery price incl. VAT with cash on delivery; omit if not offered */
  feedDeliveryPriceCod?: number;
  /** Item price from which delivery is free */
  feedFreeDeliveryFrom?: number;
}
