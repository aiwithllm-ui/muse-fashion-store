# Gulmara Suits

A responsive Gulmara Suits storefront and matching store studio inspired by the supplied Figma community design. The frontend uses plain HTML, CSS, and JavaScript. Vercel Functions validate checkout and admin changes. Neon Postgres stores orders, catalog overrides, categories, coupons, and order activity; private Vercel Blob stores uploaded product images and provides a fallback for orders placed before the database was connected.

## Preview locally

From this folder:

```bash
python3 -m http.server 4173 --directory dist
```

Open `http://localhost:4173`.

The Python server previews the storefront and admin design only. Checkout and admin actions require the Vercel Functions, database, and a connected private Blob store. After linking the project to Vercel, use `npx vercel dev` for a local end-to-end test.

## Shopping flow

Browse 30 products, filter and sort, search, choose a product size and color, save favorites, edit the bag, apply promo code `GULMARA10`, and place a demo order. Prices and totals are in Indian rupees. Bag, wishlist, and order history are stored in the browser. Submitted orders are validated by `/api/orders` and saved in Postgres when `DATABASE_URL` is set. Receipt links retrieve a limited order summary from the server.

Checkout creates a durable demo order record but does not charge a card, send email, reserve inventory, or initiate fulfillment. This is a showcase prototype, not a live merchant checkout. Connect a **private** Vercel Blob store to the Vercel project before accepting orders or uploading images; the project uses Vercel OIDC to access it.

## Store studio

Open `/admin.html` from the storefront's Admin Studio navigation, mobile menu, or footer. The sign-in page has **Sign in**, **Request access**, and (until the first owner is created) **Owner setup**. New accounts are stored as pending in Neon. The approved owner reviews them in the **Access** section and can approve, decline, or revoke access. Revocation invalidates active sessions. Passwords use salted scrypt hashes; browser sessions use random opaque tokens stored only as hashes in Postgres, expire after four hours, and are sent in Secure HttpOnly SameSite cookies. Account and order mutations require same-origin requests. The private `MUSE_ADMIN_KEY` is used only to create the first owner account, and only while no owner exists.

The studio shows store metrics, searchable and paginated orders, review status controls, activity notes, product and category editing, colour-specific photo uploads, and percentage or fixed rupee coupons. The Overview includes 7, 30, and 90 day order analytics: daily order and demo value trends, comparisons with the preceding period, average and approved order value, order status, most ordered products, and coupon use. Figures come from stored orders in Neon; there is no visitor or payment tracking, so the dashboard does not report conversion rates or collected revenue. Changes take effect on the storefront and server-side checkout. The default `GULMARA10` offer can be edited or disabled from the studio. Approved users can change their own password.

## Database setup

1. Create a Neon Postgres project in the region nearest your customers.
2. Run [db/schema.sql](db/schema.sql) in the Neon SQL Editor. It can be rerun safely to add the admin account tables to an existing project.
3. Add the pooled Neon connection string as `DATABASE_URL` in the Vercel project's environment variables. Keep it secret. Add a different, randomly generated 32+ character value as `MUSE_ADMIN_KEY`. Do not put either value in GitHub or browser JavaScript.
4. Redeploy the Vercel project so its Functions load the new environment variables.
5. Open `/admin.html` and use **Owner setup** once with `MUSE_ADMIN_KEY`, your email, and a 12+ character password. After signing in, review staff access requests under **Access**. Use **Import earlier orders** to copy any existing private Blob orders to Postgres. The import is idempotent and leaves the original Blob records intact.

If `DATABASE_URL` is unset, the public catalog uses its built-in products and checkout keeps using the original private Blob order storage. The admin studio is unavailable until both environment variables are set.

The new apparel uses local model photos for both available colours. The original model photos remain on most earlier products; two older women's images were replaced with more modest, product-accurate photos. Accessories use local product photography. The `variantMedia` map in `dist/app.js` selects the corresponding files for the catalog, product page, bag, and receipts. Some earlier photos and editorial images are served from Unsplash and require an internet connection.
