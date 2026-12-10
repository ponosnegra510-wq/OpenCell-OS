# GPL notice — RPCS3

RPCS3 is licensed under the GNU General Public License v2.0 or later.

* Upstream: https://github.com/rpcs3/rpcs3
* Linux builds: https://github.com/rpcs3/rpcs3-binaries-linux

OpenCell-OS does not modify or link against RPCS3. The emulator is executed as
an independent process. The `rpcs3-compat` script is a shell launcher only.

When distributing an ISO that bundles RPCS3, include the complete corresponding
source (or the upstream written offer) and the full `COPYING` text. The build
script `fetch-rpcs3.sh` stores the upstream release tag in `app/VERSION`, which
identifies the exact source revision.

No PlayStation 3 firmware, game dumps, keys, or Sony assets are distributed by
this project.
