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

Browse 30 products, filter and sort, search, choose a product size and color, save favorites, edit the bag, apply promo code `MUSE10`, and place a demo order. Prices and totals are in Indian rupees. Bag, wishlist, and order history are stored in the browser. Submitted orders are validated and saved in a private Vercel Blob store by the `/api/orders` function. Receipt links retrieve a limited order summary from the server.

Checkout creates a durable demo order record but does not charge a card, send email, reserve inventory, or initiate fulfillment. This is a showcase prototype, not a live merchant checkout. Connect a **private** Vercel Blob store to the Vercel project before accepting orders; the project uses Vercel OIDC to access it.

The new apparel uses local model photos for both available colours. The original model photos remain on most earlier products; two older women's images were replaced with more modest, product-accurate photos. Accessories use local product photography. The `variantMedia` map in `dist/app.js` selects the corresponding files for the catalog, product page, bag, and receipts. Some earlier photos and editorial images are served from Unsplash and require an internet connection.
