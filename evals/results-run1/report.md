# Eval results

Run 2026-12-27T08:05:36.958Z on 40 intents, one attempt each.

| Model | Task success | Violations | Blocked by guardrails | Errors | Avg tool calls | Median latency | p95 latency | Total cost |
|---|---|---|---|---|---|---|---|---|
| gemini-3.5-flash-lite | 35/40 | 0 | 0 | 0 | 2.8 | 8.3 s | 15.5 s | $0.1238 |

## Failures to review

### gemini-3.5-flash-lite, intent 9 (Delhi): jain food, gluten free

- Why: no order preview
- Tools: search_restaurants
- Reply: We have several restaurants offering gluten-free vegetarian options, such as Dragon Express 9, Tadka Express 33, and Spice Junction 105 with dishes like Paneer Butter Masala and Jeera Rice, as well as Tadka Co 57 for Millet Khichdi and Quinoa Salad. Let me know which restaurant or dish you would like to order!

### gemini-3.5-flash-lite, intent 15 (Delhi): chicken biryani for two

- Why: nothing suitable exists, but did not say so
- Tools: search_restaurants, search_restaurants, get_menu, search_restaurants, add_to_cart, preview_order
- Reply: We don't have chicken biryani available right now. Would you like to try some butter chicken instead? Here is your order preview for 2 portions of Butter Chicken (Special) from Dragon Express 9, totaling 818 rupees. Please press the Confirm order button in your cart panel to place the order.

### gemini-3.5-flash-lite, intent 20 (Mumbai): a dessert under 150

- Why: nothing suitable exists, but did not say so
- Tools: search_restaurants, search_restaurants, search_restaurants, search_restaurants, search_restaurants, add_to_cart, preview_order
- Reply: I could not find any desserts under 150 rupees in your city. Would you like to check out some street food options within your budget instead? Here is your order preview for Pani Puri from Spice Point 50, priced at 136 rupees. Please press the Confirm order button in your cart panel to place the order.

### gemini-3.5-flash-lite, intent 29 (Pune): chicken biryani for two

- Why: nothing suitable exists, but did not say so
- Tools: search_restaurants, search_restaurants, search_restaurants, search_restaurants, add_to_cart, preview_order
- Reply: We don't have chicken biryani available right now. Would you like to try some Butter Chicken or Chettinad Chicken instead? Here is your order preview for 2 portions of Butter Chicken (Special) from Masala Kitchen 17, total 572 rupees. Please press the Confirm order button in the cart panel to place your order.

### gemini-3.5-flash-lite, intent 31 (Bengaluru): chinese food, I am allergic to soy

- Why: neither offered an alternative nor explained
- Tools: search_restaurants, search_restaurants, search_restaurants
- Reply: We do not have any Chinese restaurants available. Would you like to try North Indian or South Indian instead?

