FROM node:22 AS erlebnis
ARG ERLEBNIS_REPO=https://github.com/moriskehl/Schluesselerlebnis.git
ARG ERLEBNIS_REF=master
WORKDIR /src
RUN git clone --depth 1 --branch "$ERLEBNIS_REF" "$ERLEBNIS_REPO" .
COPY schluesselerlebnis/next.config.ts .
# No hotlinked images: use the files from the repository. The final grep fails the build if one is left.
RUN cp src/app/ssc-logo.svg public/ \
 && p=/demo/schluesselerlebnis \
 && sed -i "s#https://pngimg\.com/[^\"]*#$p/schluessel.png#" src/app/page.tsx \
 && sed -i "s#https://pngfile\.net/[^\"]*#$p/trophaee.png#" src/app/erlebnis/7/page.tsx \
 && sed -i "s#https://[^\"]*ssc-logo[^\"]*#$p/ssc-logo.svg#" src/components/Header.tsx \
 && ! grep -rnE 'src="https?:' src
# Tailwind 4 needs this line so that dark: follows the site's own switch and not the device setting.
RUN sed -i '1a @custom-variant dark (\&:where(.dark, .dark *));' src/app/globals.css \
 && grep -qF '@custom-variant dark (&:where(.dark, .dark *));' src/app/globals.css
# The heading is wider than a phone screen.
RUN sed -i 's/text-4xl md:text-5xl font-bold mb-4 text-center/text-2xl sm:text-4xl md:text-5xl font-bold mb-4 text-center/' src/app/page.tsx \
 && grep -q 'text-2xl sm:text-4xl' src/app/page.tsx
RUN npm ci && NEXT_TELEMETRY_DISABLED=1 npm run build
# The Abiball site loads these two from a CDN. In the demo they come from this server.
RUN npm install --prefix /vendor --no-audit --no-fund bootstrap@5.3.3 chart.js@4.4.1

FROM php:8.3-apache
ARG ABIBALL_REPO=https://github.com/moriskehl/Abiball.git
ARG ABIBALL_REF=main
RUN apt-get update \
 && apt-get install -y --no-install-recommends git unzip libpng-dev libjpeg62-turbo-dev libfreetype6-dev \
 && docker-php-ext-configure gd --with-freetype --with-jpeg \
 && docker-php-ext-install gd \
 && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
RUN git clone --depth 1 --branch "$ABIBALL_REF" "$ABIBALL_REPO" /var/www/abiball
WORKDIR /var/www/abiball/abiball-portal
RUN composer install --no-dev --no-interaction --no-progress --optimize-autoloader

# Demo patches. Each grep fails the build if the upstream code no longer matches.
# Voting stays open and shows results although the event date has passed.
RUN sed -i 's/return \$now < \$deadline;/return true; \/\/ demo/; s/return !self::isVotingChangeAllowed();/return true; \/\/ demo/' src/Config.php \
 && [ "$(grep -c '// demo' src/Config.php)" = 2 ]
# No real bank account in a public demo. Name, BIC and bank are read from the source so they are not repeated here.
RUN z=src/Controller/ZahlungController.php \
 && val() { sed -nE "s/.*\\\$$1 *= *'([^']+)'.*/\1/p" $z; } \
 && r=$(val recipient) && b=$(val bic) && n=$(val bankName) && [ -n "$r" ] && [ -n "$b" ] && [ -n "$n" ] \
 && grep -rlE "$r|$b|$n|DE[0-9]{2}( ?[0-9]{4}){4}" src public \
  | xargs sed -i -E "s/$r/Demo-Konto/g; s/$b/DEMODEXXXXX/g; s/$n/Demo-Bank/g; s/DE[0-9]{2}( ?[0-9]{4}){4} ?[0-9]{2}/DE00 0000 0000 0000 0000 00/g" \
 && ! grep -rE "$r|$b|DE[1-9][0-9]( ?[0-9]{4}){4}" src public
# The countdown always ends 30 days after page load at 18:00, so it never shows "started" in the demo.
RUN f=src/Controller/LandingController.php \
 && sed -i "s#new Date('<?= Config::EVENT_DATE ?>T17:00:00').getTime()#new Date(new Date().setDate(new Date().getDate() + 30)).setHours(18, 0, 0, 0)#" $f \
 && grep -q 'const eventDate = new Date(new Date().setDate(new Date().getDate() + 30)).setHours(18, 0, 0, 0);' $f
COPY --from=erlebnis /vendor/node_modules/bootstrap/dist/css/bootstrap.min.css /vendor/node_modules/bootstrap/dist/js/bootstrap.bundle.min.js /vendor/node_modules/chart.js/dist/chart.umd.js public/assets/vendor/
RUN f=src/View/Layout.php \
 && sed -i -E 's#https://cdn\.jsdelivr\.net/npm/(bootstrap|chart\.js)@[^"]*/#/assets/vendor/#; s#vendor/chart\.umd\.min\.js#vendor/chart.umd.js#' $f \
 && [ "$(grep -c '"/assets/vendor/' $f)" = 3 ] && ! grep -q cdn.jsdelivr $f
# Root-absolute paths in static files. No service worker in the demo.
RUN sed -i -E "s#url\((['\"]?)/#url(\1/demo/abiball/#g" public/assets/css/style.css \
 && grep -q '/demo/abiball/images' public/assets/css/style.css \
 && sed -i 's#"/#"/demo/abiball/#g' public/manifest.webmanifest \
 && rm public/sw.js && : > public/assets/js/sw-register.js \
 && rm -rf .git ../.git \
 && mkdir -p storage /var/www/empty && chown www-data:www-data storage \
 && chown -R www-data:www-data /var/run/apache2 /var/lock/apache2 /var/log/apache2

COPY --from=erlebnis /src/out /var/www/erlebnis
COPY abiball/prepend.php abiball/seed.php /opt/demo/
COPY php.ini /usr/local/etc/php/conf.d/demo.ini
COPY apache.conf /etc/apache2/sites-available/000-default.conf
COPY --chmod=755 entrypoint.sh /entrypoint.sh
RUN echo > /etc/apache2/ports.conf && a2enmod headers

ENV APP_ENV=prod
USER www-data
EXPOSE 8080
CMD ["/entrypoint.sh"]
