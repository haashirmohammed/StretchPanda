#!/bin/bash
# Shows live force readings from StretchPanda over Bluetooth.
# Everything this installs stays inside this folder, in "panda".

cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1

# On a Mac without Apple's developer tools, /usr/bin/python3 exists but is only
# a placeholder that opens an install window, so check for the tools as well.
PYTHON="$(command -v python3)"
if [ "$PYTHON" = "/usr/bin/python3" ] && ! xcode-select -p >/dev/null 2>&1; then
  PYTHON=""
fi
if [ -z "$PYTHON" ] || ! "$PYTHON" --version >/dev/null 2>&1; then
  echo "Python 3 is not installed on this Mac, or it is not working."
  echo "1. Go to https://www.python.org/downloads/ and download Python for macOS."
  echo "2. Open the downloaded file and follow the installer."
  echo "3. Close this Terminal window, open a new one, and run the same command again."
  exit 1
fi

if ! panda/bin/python -c "" >/dev/null 2>&1; then
  echo "First run: creating the panda environment..."
  if ! "$PYTHON" -m venv --clear panda; then
    echo "Could not create the panda environment. Copy the message above and ask for help."
    exit 1
  fi
fi

if ! panda/bin/python -c "import bleak" >/dev/null 2>&1; then
  echo "Installing bleak, the Bluetooth library. This can take a minute..."
  # Only use ready-made packages: building them on the Mac is slow and can fail.
  if ! panda/bin/python -m pip install --no-cache-dir --disable-pip-version-check --only-binary :all: bleak; then
    echo "Could not install bleak. Check your internet connection and run the same command again."
    echo "If it still fails, copy the messages above and ask for help."
    exit 1
  fi
fi

exec panda/bin/python read_force.py
