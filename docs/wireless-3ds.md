---
title: Wireless 3DS
nav_order: 6
---

# Wireless 3DS
{: .no_toc }

The **Wireless 3DS** plugin gets a save straight from the 3DS and sends the new one back over Wi-Fi,
without taking out the SD card. It is on by default; you can turn it off on the **Plugins** page.

1. TOC
{:toc}

![The Plugins page](assets/shots/plugins.webp)

## What you need

- A 3DS with **Luma3DS**.
- **Checkpoint**, with a backup of your game.
- **ftpd** running on the 3DS, on the same Wi-Fi as the computer. Its address is shown at the top of the
  ftpd screen, for example `192.168.1.12:5000`.

## Get a save from the 3DS

1. On the 3DS: Checkpoint → your game → **Backup**, then start ftpd.
2. In PokeHop: **From the 3DS**, type the address, then **Connect**.

![Connecting to the 3DS](assets/shots/console-connect.webp)

3. Pick the backup, then **Use this backup**.

![The Checkpoint backups found on the 3DS](assets/shots/console-get.webp)

The save is copied to the computer, in `Documents/PokeHop/3ds`. Nothing changes on the 3DS at this step.

![The Black save, fetched from the 3DS](assets/shots/console-got.webp)

## Send a save to the 3DS

Once the new save is written, **Send to the 3DS** puts it into a **new** Checkpoint backup folder,
then reads it back to check it. The old backups are never overwritten.

![Sending the new save to the 3DS](assets/shots/adv-gb-send.webp)

On the 3DS: Checkpoint → your game → the new backup (named `pokehop-…`) → **Restore**.

| Page | From the 3DS | Send to the 3DS |
|---|---|---|
| Gen 3 → Black/White | The Black/White save | The new Black/White save |
| Gen 1/2 → Virtual Console | A Virtual Console backup | Your Game Boy save, into the Virtual Console game |
| Advanced transfer | A Sun, Moon, Ultra Sun or Ultra Moon save | The new Gen 7 save |

{: .note }
Gen 3 saves live on Game Boy Advance cartridges, which the 3DS can't read: they always come from a
file on the computer.
