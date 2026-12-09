# HTTPS with AWS ACM (ALB)

ACM certificates are **not** installed into nginx on EC2.  
Attach the ACM cert to an **Application Load Balancer** HTTPS listener; EC2 runs HTTP only.

## Architecture

```
Browser --HTTPS:443--> ALB (ACM cert) --HTTP:80--> EC2 nginx --> :3000 / :7007 Backstage
```

## Client / AWS inputs you need

1. ACM certificate ARN (same region as ALB), status **Issued**
2. Public FQDN covered by that cert (e.g. `idp.example.com`)
3. VPC / subnets for ALB
4. Permission to create ALB, target group, listeners, SG, DNS record

## EC2 (this repo)

```bash
sudo bash scripts/enable-alb-http.sh idp.example.com

# secrets / env
export APP_BASE_URL=https://idp.example.com
source ./scripts/load-env.sh --aws nh44/backstage   # or your secret ARN
bash scripts/start.sh
```

Do **not** run `enable-https.sh` when using ACM+ALB (that mode expects local PEM files).

## ALB (AWS Console or CLI)

1. **Target group** (HTTP, port **80**)
   - Register the EC2 instance
   - Health check path: `/healthz` (or `/`)
2. **Application Load Balancer**
   - Scheme: internet-facing
   - Listener **443 HTTPS** → forward to target group  
     Certificate: select the ACM cert
   - Listener **80 HTTP** → redirect to HTTPS (recommended)
3. **Security groups**
   - ALB SG: inbound 443 (and 80) from users
   - EC2 SG: inbound **80 from ALB SG only**
4. **DNS**
   - `idp.example.com` → ALB DNS name (Alias/A or CNAME)
5. **Entra**
   - Redirect URI: `https://idp.example.com/api/auth/microsoft/handler/frame`

## Verify

```bash
# on EC2
ss -lntp | grep ':80'
curl -sI http://127.0.0.1/healthz

# from your laptop
curl -sI https://idp.example.com/
```
