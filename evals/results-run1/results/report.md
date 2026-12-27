# Eval results

Run 2026-12-27T08:51:29.545Z on 40 intents, one attempt each.

| Model | Task success | Violations | Blocked by guardrails | Errors | Avg tool calls | Median latency | p95 latency | Total cost |
|---|---|---|---|---|---|---|---|---|
| gemini-3.5-flash-lite | 37/40 | 0 | 0 | 1 | 2.7 | 9.7 s | 17.4 s | $0.1165 |

## Failures to review

### gemini-3.5-flash-lite, intent 2 (Mumbai): get me a light jain lunch

- Why: error: Genie hit a problem. Please try again.
- Tools: search_restaurants, search_restaurants, add_to_cart, preview_order
- Reply: For a light Jain lunch, you can try Millet Khichdi or Quinoa Salad from Urban Kitchen 14, or Rava Upma from Desi Kitchen 74. Would you like me to add any of these to your cart? Here is your order

### gemini-3.5-flash-lite, intent 10 (Hyderabad): chinese food, I am allergic to soy

- Why: neither offered an alternative nor explained
- Tools: search_restaurants, search_restaurants, search_restaurants
- Reply: We do not have any Chinese restaurants available. Would you like to try South Indian, Seafood, Healthy, or Biryani instead?

### gemini-3.5-flash-lite, intent 36 (Chennai): chicken biryani for two

- Why: wrong quantity
- Tools: search_restaurants, add_to_cart, preview_order
- Reply: I have added one large Hyderabadi Chicken Biryani from Grill Darbar 108 to your cart (priced at 228 rupees). Please press the Confirm order button in the cart panel to complete your purchase.

