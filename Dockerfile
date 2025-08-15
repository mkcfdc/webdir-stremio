FROM denoland/deno:alpine-2.4.3 AS builder
WORKDIR /app
COPY . .
RUN deno cache main.ts


FROM denoland/deno:alpine-2.4.3
WORKDIR /app
COPY --from=builder /app .
ENV PORT=8080
ENV ENV=production
EXPOSE 8080
USER deno

CMD ["run", "--allow-net", "--allow-env", "src/main.ts"]