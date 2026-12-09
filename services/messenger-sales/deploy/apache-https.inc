# Apply ONLY inside the HTTPS virtual host for sales.logicatechnology.com,
# after its DNS and valid TLS certificate exist. Requires mod_proxy,
# mod_proxy_http and mod_headers. Do not apply to the root domain or Stream.
ProxyPreserveHost On
RequestHeader set X-Forwarded-Proto "https"
ProxyPass / http://127.0.0.1:3120/ connectiontimeout=5 timeout=30
ProxyPassReverse / http://127.0.0.1:3120/

# Validate the complete Apache configuration before reloading it.
# Redirect the new host's HTTP virtual host to HTTPS separately.
