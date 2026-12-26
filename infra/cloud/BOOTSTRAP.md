# Start `infra/cloud` from nothing

After [bootstrap](../bootstrap/BOOTSTRAP.md): its secrets are in 1Password and in GitHub.

1. **Deploy**: create `infra_cloud_main` from `main`. `tofu-cd.yml` builds the backup's image
   and applies.

    ```bash
    git push origin main:infra_cloud_main
    ```

    If the domain already has mail rules, creating them again fails. Bring each in first, from
    your computer: `tofu import 'cloudflare_email_routing_address.destination' <account>/<address id>`.

2. **Mail**: Cloudflare sends a link to `tis.monsieurtis@gmail.com`. Until it is clicked, what is
   sent to `@monsieurtis.com` is dropped without a word. Its state is in Cloudflare → Email →
   Email Routing → Destination addresses.

3. **Backups**: run them once, without waiting for the night.

    ```bash
    for app in identity linlin kuma hawkeye; do
        gcloud run jobs execute $app-backup --region europe-west1 --project monsieurtis-498621 --wait
    done
    ```

- [ ] Neon has the projects `identity`, `linlin`, `kuma` and `hawkeye`
- [ ] R2 has the buckets `identity`, `linlin`, `kuma` and `hawkeye`, each with a dump in `dbBackup/`
- [ ] A message to `support@monsieurtis.com` arrives

Next: [identity](../identity/BOOTSTRAP.md).
