# Muse Fashion

A responsive fashion storefront inspired by the supplied Figma community design. The storefront uses plain HTML, CSS, and JavaScript, with Vercel Functions and a private Vercel Blob store for demo orders.

## Preview locally

From this folder:

```bash
python3 -m http.server 4173 --directory dist
```

Open `http://localhost:4173`.

The Python server previews the storefront only. Checkout requires the Vercel Functions and a connected private Blob store. After linking the project to Vercel, use `npx vercel dev` for a local end-to-end checkout test.

## Shopping flow

Browse the catalog, filter and sort, search, choose a product size and color, save favorites, edit the bag, apply promo code `MUSE10`, and place a demo order. Prices and totals are in Indian rupees. Bag, wishlist, and order history are stored in the browser. Submitted orders are validated and saved in a private Vercel Blob store by the `/api/orders` function. Receipt links retrieve a limited order summary from the server.

Checkout creates a durable demo order record but does not charge a card, send email, reserve inventory, or initiate fulfillment. This is a showcase prototype, not a live merchant checkout. Connect a **private** Vercel Blob store to the Vercel project before accepting orders; the project uses Vercel OIDC to access it.

Fashion photography is served from Unsplash and requires an internet connection. Accessory product art is included locally.

Colour swatches update the selected product media in the catalog, product page, bag, and receipts. Bags have separate SVG artwork for each colour; photographic items use a visual colour preview until dedicated images for each variant are available. Add those images to `variantMedia` in `dist/app.js` to replace the preview treatment.
