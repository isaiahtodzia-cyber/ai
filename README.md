# Astra Lens

Astra Lens is a phone-first website for iPhone Safari. Open it directly from GitHub Pages and add it to your Home Screen. No app package, computer, server, or API-key form is required for the built-in experience.

## Open on iPhone

After GitHub Pages publishes the repository, open:

`https://isaiahtodzia-cyber.github.io/ai/`

In Safari, tap **Share → Add to Home Screen**. Allow camera and speech permissions when prompted.

## Included

- Live item camera capture
- Local item identification for common resale categories
- Sold-price estimate cards and an eBay completed-listings link
- Profit, shipping, fee, and ROI calculator
- Voice commands such as `set cost 25`, `set sale 150`, and `open room scan`
- Room camera capture workflow
- Interactive 3-D room approximation with orbit and pinch controls
- Furniture blocks and room JSON export
- Installable PWA shell

## Important limitation

A normal website cannot silently use a ChatGPT Plus/Pro subscription as an API credential. ChatGPT subscriptions and developer API access are separate systems. The website therefore uses a local demo identification catalog and eBay search links without asking you for a key.

The room mode builds an approximate 3-D model from captures and dimensions. Exact automatic room geometry requires a native LiDAR/RoomPlan app.
