#!/usr/bin/env bash
# ==============================================================================
# NORA BROWSER — TURNKEY WIREGUARD VPN EXIT NODE DEPLOYMENT SCRIPT
# Tested on: Ubuntu 20.04 / 22.04 / 24.04 LTS & Debian 11 / 12
# ==============================================================================
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

echo -e "${BLUE}=====================================================${NC}"
echo -e "${CYAN}      NORA BROWSER — WIREGUARD SERVER SETUP        ${NC}"
echo -e "${BLUE}=====================================================${NC}"

if [ "$(id -u)" -ne 0 ]; then
    echo -e "${RED}[ERROR] This script must be run as root.${NC}"
    exit 1
fi

# Detect public network interface
PRIMARY_IF=$(ip -o route get 1.1.1.1 2>/dev/null | awk '{print $5}' | head -n1)
if [ -z "$PRIMARY_IF" ]; then
    PRIMARY_IF=$(ip -4 route ls | grep default | awk -F "dev " '{print $2}' | awk '{print $1}' | head -n1)
fi

echo -e "${GREEN}[*] Detected primary internet interface: ${PRIMARY_IF}${NC}"

# Install WireGuard and dependencies
echo -e "${GREEN}[*] Updating packages and installing WireGuard...${NC}"
apt-get update -y
apt-get install -y wireguard wireguard-tools iptables qrencode curl

# Enable IP forwarding
echo -e "${GREEN}[*] Enabling IPv4 and IPv6 packet forwarding...${NC}"
cat << 'EOF' > /etc/sysctl.d/99-nora-vpn.conf
net.ipv4.ip_forward=1
net.ipv6.conf.all.forwarding=1
EOF
sysctl -p /etc/sysctl.d/99-nora-vpn.conf >/dev/null

# Generate WireGuard Server Keys
WG_DIR="/etc/wireguard"
mkdir -p "$WG_DIR"
chmod 700 "$WG_DIR"

if [ ! -f "$WG_DIR/server_private.key" ]; then
    echo -e "${GREEN}[*] Generating server Curve25519 cryptographic keys...${NC}"
    wg genkey | tee "$WG_DIR/server_private.key" | wg pubkey > "$WG_DIR/server_public.key"
    chmod 600 "$WG_DIR/server_private.key"
fi

SERVER_PRIV_KEY=$(cat "$WG_DIR/server_private.key")
SERVER_PUB_KEY=$(cat "$WG_DIR/server_public.key")

# Determine Public IPv4
SERVER_IP=$(curl -s4 https://api.ipify.org || curl -s4 https://ifconfig.me || echo "YOUR_SERVER_PUBLIC_IP")
WG_PORT=51820
SUBNET="10.66.0.1/24"

# Create wg0.conf
echo -e "${GREEN}[*] Writing /etc/wireguard/wg0.conf...${NC}"
cat << EOF > "$WG_DIR/wg0.conf"
[Interface]
Address = $SUBNET
ListenPort = $WG_PORT
PrivateKey = $SERVER_PRIV_KEY
SaveConfig = false

PostUp = iptables -A FORWARD -i wg0 -j ACCEPT; iptables -t nat -A POSTROUTING -o $PRIMARY_IF -j MASQUERADE
PostDown = iptables -D FORWARD -i wg0 -j ACCEPT; iptables -t nat -D POSTROUTING -o $PRIMARY_IF -j MASQUERADE
EOF

chmod 600 "$WG_DIR/wg0.conf"

# Enable and start service
echo -e "${GREEN}[*] Starting WireGuard service...${NC}"
systemctl enable wg-quick@wg0
systemctl restart wg-quick@wg0

echo -e "\n${BLUE}=====================================================${NC}"
echo -e "${GREEN}   NORA VPN SERVER NODE SUCCESSFULLY CONFIGURED!    ${NC}"
echo -e "${BLUE}=====================================================${NC}"
echo -e "Copy these parameters into NORA Browser Admin Panel:\n"
echo -e "  ${CYAN}Public IP / Endpoint:${NC}  $SERVER_IP"
echo -e "  ${CYAN}Port:${NC}                  $WG_PORT"
echo -e "  ${CYAN}Server Public Key:${NC}     $SERVER_PUB_KEY"
echo -e "  ${CYAN}Allowed IPs:${NC}           0.0.0.0/0, ::/0"
echo -e "  ${CYAN}DNS:${NC}                   1.1.1.1, 1.0.0.1"
echo -e "${BLUE}=====================================================${NC}\n"
