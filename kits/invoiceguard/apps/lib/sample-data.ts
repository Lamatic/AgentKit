// Generated from ../assets/samples and tests/run-checker.mjs. Bundled as code so it works on Vercel.

export const po_mismatch = "NIMBUS LABS PRIVATE LIMITED\n4th Floor, Prestige Tech Park, Bengaluru, Karnataka 560103\nGSTIN: 29AAGCN5678K1ZO\n\nPURCHASE ORDER\nPO No: NL/PO/2026/0412          PO Date: 02-12-2026\nVendor: Vertex Systems Pvt Ltd, Pune (GSTIN 27AABCV1234F1ZO)\n\n#  Item                                   HSN        Qty   Rate (Rs)    Amount (Rs)\n1  Dell Latitude 3550 Laptop (i5/16GB)    84713010   20    52,000.00    10,40,000.00\n2  Logitech MK270 Keyboard Mouse Combo    84716060   20     1,450.00       29,000.00\n3  LG 27MP400 27 inch Monitor             85285200   10     9,800.00       98,000.00\n\nSub total: 11,67,000.00\nIGST @ 18%: 2,10,060.00\nPO Total: 13,77,060.00\n\nDelivery to Bengaluru office. Payment 30 days from receipt of goods.\nApproved by: Priya Raman, Procurement\n";
export const invoice_mismatch = "VERTEX SYSTEMS PVT LTD\nPlot 18, Hinjewadi Phase 2, Pune, Maharashtra 411057\nGSTIN: 27AABCV1234F1ZO\n\nTAX INVOICE\nInvoice No: VS/26-27/1187     Invoice Date: 10-12-2026\nPO Ref: NL/PO/2026/0412\nBill To: Nimbus Labs Private Limited, Bengaluru, Karnataka\nBuyer GSTIN: 29AAGCN5678K1ZO\n\n#  Description                            HSN/SAC    Qty   Rate       Taxable     GST%  CGST       SGST\n1  Dell Latitude 3550 Laptop (i5/16GB)    84713010   20    54,500.00  10,90,000.00 18   98,100.00  98,100.00\n2  Logitech MK270 Keyboard Mouse Combo    84716060   20     1,450.00     29,000.00 18    2,610.00   2,610.00\n3  LG 27MP400 27 inch Monitor             85285200   10     9,800.00     98,000.00 18    8,820.00   8,820.00\n4  Installation and setup charges         998713      1    15,000.00     15,000.00 18    1,350.00   1,350.00\n\nTaxable value: 12,32,000.00\nCGST: 1,10,880.00\nSGST: 1,10,880.00\nGrand Total: 14,53,760.00\nAmount in words: Fourteen lakh fifty three thousand seven hundred sixty only\n\nBank: HDFC Bank, Pune. Payment due in 30 days.\n";
export const grn_mismatch = "NIMBUS LABS PRIVATE LIMITED - STORES\nGOODS RECEIPT NOTE\nGRN No: GRN-2026-1093       Date: 09-12-2026\nAgainst PO: NL/PO/2026/0412   Vendor: Vertex Systems Pvt Ltd\n\n#  Item                                   Qty Ordered   Qty Received   Remarks\n1  Dell Latitude 3550 Laptop (i5/16GB)    20            18             2 units short, vendor to send later\n2  Logitech MK270 Keyboard Mouse Combo    20            20             OK\n3  LG 27MP400 27 inch Monitor             10            10             OK\n\nReceived by: Arjun K (Stores)\n";
export const audit_mismatch = {
 "verdict": "HOLD",
 "refs": {
  "invoice_number": "VS/26-27/1187",
  "invoice_date": "10-12-2026",
  "po_number": "NL/PO/2026/0412",
  "grn_number": "GRN-2026-1093"
 },
 "summary": {
  "holds": 4,
  "reviews": 0,
  "lines_checked": 4,
  "unverified_values": 0
 },
 "money": {
  "invoice_total": 1453760,
  "computed_total": 1453760,
  "taxable": 1232000,
  "cgst": 110880,
  "sgst": 110880,
  "igst": 0,
  "overbilled_taxable": 154000,
  "not_on_po_taxable": 15000,
  "amount_to_hold": 199420
 },
 "money_text": {
  "invoice_total": "₹14,53,760",
  "computed_total": "₹14,53,760",
  "taxable": "₹12,32,000",
  "cgst": "₹1,10,880",
  "sgst": "₹1,10,880",
  "igst": "₹0",
  "overbilled_taxable": "₹1,54,000",
  "not_on_po_taxable": "₹15,000",
  "amount_to_hold": "₹1,99,420"
 },
 "money_notes": "amount_to_hold = how much of this invoice should not be paid yet (overbilled value + items not on the PO, plus the GST charged on those two). It is NOT a GST amount. A wrong tax type (CGST+SGST vs IGST) is a separate problem with no amount of its own.",
 "gst": {
  "seller": {
   "ok": true,
   "value": "27AABCV1234F1ZO",
   "state": "27",
   "stateName": "Maharashtra"
  },
  "buyer": {
   "ok": true,
   "value": "29AAGCN5678K1ZO",
   "state": "29",
   "stateName": "Karnataka"
  },
  "supply": "inter-state (IGST)"
 },
 "lines": [
  {
   "line": 1,
   "description": "Dell Latitude 3550 Laptop (i5/16GB)",
   "hsn": "84713010",
   "invoice_qty": 20,
   "po_qty": 20,
   "received_qty": 18,
   "invoice_rate": 54500,
   "po_rate": 52000,
   "status": "overbilled",
   "overbilled_by": 154000
  },
  {
   "line": 2,
   "description": "Logitech MK270 Keyboard Mouse Combo",
   "hsn": "84716060",
   "invoice_qty": 20,
   "po_qty": 20,
   "received_qty": 20,
   "invoice_rate": 1450,
   "po_rate": 1450,
   "status": "ok"
  },
  {
   "line": 3,
   "description": "LG 27MP400 27 inch Monitor",
   "hsn": "85285200",
   "invoice_qty": 10,
   "po_qty": 10,
   "received_qty": 10,
   "invoice_rate": 9800,
   "po_rate": 9800,
   "status": "ok"
  },
  {
   "line": 4,
   "description": "Installation and setup charges",
   "hsn": "998713",
   "invoice_qty": 1,
   "po_qty": null,
   "received_qty": null,
   "invoice_rate": 15000,
   "po_rate": null,
   "status": "not on PO"
  }
 ],
 "findings": [
  {
   "severity": "hold",
   "code": "QTY_OVER_RECEIVED",
   "line": 1,
   "message": "Billed 20 but only 18 were received.",
   "excess_qty": 2
  },
  {
   "severity": "hold",
   "code": "RATE_ABOVE_PO",
   "line": 1,
   "message": "Rate is ₹54,500 but the PO agreed ₹52,000.",
   "diff_per_unit": 2500
  },
  {
   "severity": "hold",
   "code": "NOT_ON_PO",
   "line": 4,
   "message": "\"Installation and setup charges\" is billed but is not on the purchase order."
  },
  {
   "severity": "hold",
   "code": "WRONG_TAX_TYPE",
   "line": null,
   "message": "Seller (Maharashtra) and buyer (Karnataka) are in different states, so this is inter-state supply and IGST should be charged. The invoice charges CGST+SGST instead (lines 1, 2, 3, 4). Input tax credit can get stuck until the vendor issues a corrected invoice."
  }
 ]
};

export const po_clean = "NIMBUS LABS PRIVATE LIMITED\nBengaluru, Karnataka   GSTIN: 29AAGCN5678K1ZO\nPURCHASE ORDER   PO No: NL/PO/2026/0398   Date: 25-11-2026\nVendor: Sharda Office Interiors, Bengaluru (GSTIN 29AACCS4321M1Z5)\n\n#  Item                              HSN       Qty   Rate (Rs)   Amount (Rs)\n1  Ergonomic mesh office chair       94013000  12    6,200.00    74,400.00\n2  Height adjustable desk 120x60     94033010   6   18,500.00  1,11,000.00\nSub total: 1,85,400.00   CGST 9%: 16,686.00   SGST 9%: 16,686.00   Total: 2,18,772.00\n";
export const invoice_clean = "SHARDA OFFICE INTERIORS\nPeenya Industrial Area, Bengaluru, Karnataka   GSTIN: 29AACCS4321M1Z5\nTAX INVOICE   Invoice No: SOI/1442   Date: 04-12-2026   PO Ref: NL/PO/2026/0398\nBill To: Nimbus Labs Private Limited   GSTIN: 29AAGCN5678K1ZO\n\n#  Description                     HSN       Qty  Rate       Taxable      GST%  CGST       SGST\n1  Ergonomic mesh office chair     94013000  12   6,200.00   74,400.00    18    6,696.00   6,696.00\n2  Height adjustable desk 120x60   94033010   6  18,500.00 1,11,000.00    18    9,990.00   9,990.00\nTaxable: 1,85,400.00   CGST: 16,686.00   SGST: 16,686.00   Grand Total: 2,18,772.00\n";
export const grn_clean = "GOODS RECEIPT NOTE  GRN-2026-1071  Date: 03-12-2026\nAgainst PO: NL/PO/2026/0398   Vendor: Sharda Office Interiors\n1  Ergonomic mesh office chair     Ordered 12   Received 12   OK\n2  Height adjustable desk 120x60   Ordered 6    Received 6    OK\nReceived by: Arjun K\n";
export const audit_clean = {
 "verdict": "APPROVE",
 "refs": {
  "invoice_number": "SOI/1442",
  "invoice_date": "04-12-2026",
  "po_number": "NL/PO/2026/0398",
  "grn_number": "GRN-2026-1071"
 },
 "summary": {
  "holds": 0,
  "reviews": 0,
  "lines_checked": 2,
  "unverified_values": 0
 },
 "money": {
  "invoice_total": 218772,
  "computed_total": 218772,
  "taxable": 185400,
  "cgst": 16686,
  "sgst": 16686,
  "igst": 0,
  "overbilled_taxable": 0,
  "not_on_po_taxable": 0,
  "amount_to_hold": 0
 },
 "money_text": {
  "invoice_total": "₹2,18,772",
  "computed_total": "₹2,18,772",
  "taxable": "₹1,85,400",
  "cgst": "₹16,686",
  "sgst": "₹16,686",
  "igst": "₹0",
  "overbilled_taxable": "₹0",
  "not_on_po_taxable": "₹0",
  "amount_to_hold": "₹0"
 },
 "money_notes": "amount_to_hold = how much of this invoice should not be paid yet (overbilled value + items not on the PO, plus the GST charged on those two). It is NOT a GST amount. A wrong tax type (CGST+SGST vs IGST) is a separate problem with no amount of its own.",
 "gst": {
  "seller": {
   "ok": true,
   "value": "29AACCS4321M1Z5",
   "state": "29",
   "stateName": "Karnataka"
  },
  "buyer": {
   "ok": true,
   "value": "29AAGCN5678K1ZO",
   "state": "29",
   "stateName": "Karnataka"
  },
  "supply": "intra-state (CGST+SGST)"
 },
 "lines": [
  {
   "line": 1,
   "description": "Ergonomic mesh office chair",
   "hsn": "94013000",
   "invoice_qty": 12,
   "po_qty": 12,
   "received_qty": 12,
   "invoice_rate": 6200,
   "po_rate": 6200,
   "status": "ok"
  },
  {
   "line": 2,
   "description": "Height adjustable desk 120x60",
   "hsn": "94033010",
   "invoice_qty": 6,
   "po_qty": 6,
   "received_qty": 6,
   "invoice_rate": 18500,
   "po_rate": 18500,
   "status": "ok"
  }
 ],
 "findings": []
};

