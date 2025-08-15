Mini Stremio addon for adding url directories to Stremio. Very simple, great for Seedboxes.

## How it works

Enter the Downloads http directory from your seedbox
Enter the basic auth username and password from your seedbox
Now Stremio will display the contents of that folder.

I recommend removing the basic auth and using tailscale to secure your web downloads folder.

Should probably add encryption to user data since it is in the URL

## Security Recommendations

I recommend running Wireguard or Tailscale and placing your downloads folder only accessable via that VPN connection. Then you can pass the folder using the VPN ip, allowing you to stream with the added benefit of encryption and without exposing your download directory to the open internet.