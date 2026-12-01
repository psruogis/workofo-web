// @ts-check
import { defineConfig, envField } from 'astro/config';
import wix from "@wix/astro";
import wixPages from "@wix/astro-pages";

import react from "@astrojs/react";
import cloudProviderFetchAdapter from "@wix/cloud-provider-fetch-adapter";
const isBuild = process.env.NODE_ENV == "production";

// https://astro.build/config
// Note: wix() htmlEmbeds injects site scripts (SEO, analytics) including the
// "Built on Wix Headless" BODY_START badge on *.wix-site-host.com. Do not set
// htmlEmbeds: false (would drop SEO embeds). The badge is stripped in
// SiteLayout + hidden via #wixheadless-banner-container in global.css.
export default defineConfig({
  integrations: [wix(), wixPages(), react()],
  security: { checkOrigin: false },
  ...(isBuild && { adapter: cloudProviderFetchAdapter({}) }),

  // Do not force slash redirects — locale roots must 200 at both /sv and /sv/
  // (and /lt / /lt/) so we never fight CDN or Redirect Manager.
  trailingSlash: "ignore",

  image: {
    domains: ["static.wixstatic.com"],
  },

  output: "server",

  // Required so Wix Secrets Manager / `wix env set` injects server secrets at runtime.
  env: {
    schema: {
      FORM_RECIPIENT: envField.string({
        context: "server",
        access: "secret",
        optional: true,
        default: "max@arvinge.se",
      }),
      RESEND_API_KEY: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      FORM_FROM_EMAIL: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      /** Set to "1" to allow mock success without RESEND_API_KEY (local only). */
      FORM_MAIL_MOCK: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
    },
  },
});