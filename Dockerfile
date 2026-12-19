FROM nginx:alpine

COPY index.html /usr/share/nginx/html/index.html
COPY assets/ /usr/share/nginx/html/assets/
COPY i18n/ /usr/share/nginx/html/i18n/
COPY iea/ /usr/share/nginx/html/iea/
COPY currency/ /usr/share/nginx/html/currency/
COPY bingo/ /usr/share/nginx/html/bingo/
COPY cup/ /usr/share/nginx/html/cup/
COPY hs-service-demo/ /usr/share/nginx/html/hs-service-demo/
COPY deploy/nginx.container.conf /etc/nginx/conf.d/default.conf
