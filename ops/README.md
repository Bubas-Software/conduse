# Implantação automática no VPS

O timer `conduse-auto-deploy.timer` verifica a branch `main` a cada cinco minutos. O serviço aguarda o sucesso do workflow `Conduse CI` para o commit exato, constrói em um volume Docker novo e troca o serviço `app` após validar a revisão. Se a troca falhar na verificação de saúde, restaura a configuração anterior. Os volumes antigos e os backups de configuração são preservados para recuperação e precisam de revisão periódica de espaço.

No VPS, instale `deploy-conduse.py` como `/docker/conduse-hml/deploy-auto.py` e os arquivos `.service` e `.timer` em `/etc/systemd/system/`. Execute `systemctl daemon-reload` e `systemctl enable --now conduse-auto-deploy.timer`. O script depende do Compose existente em `/docker/conduse-hml/docker-compose.yml`, do Docker, de Python 3 e de acesso público ao GitHub. Use `python3 /docker/conduse-hml/deploy-auto.py --check` para consultar sem publicar.

Consulte `journalctl -u conduse-auto-deploy.service` e `systemctl list-timers conduse-auto-deploy.timer`. Para pausar, execute `systemctl disable --now conduse-auto-deploy.timer`. Atualizações do script e das unidades devem ser instaladas no VPS separadamente.
