#!/bin/bash
# install.sh <address of FOSSBilling> <database host> <port> <user> <password> <database>: FOSSBilling's own installer, filled in.
curl -fsS -X POST "$1/install/install.php?a=install" --data-urlencode "system_url=$1/" -d currency_code=EUR \
  -d "database_hostname=$2" -d "database_port=$3" -d "database_username=$4" -d "database_password=$5" -d "database_name=$6" \
  -d admin_name=Demo -d admin_email=admin@example.com -d admin_password=Automatio-demo-1 | grep -q "/admin"
