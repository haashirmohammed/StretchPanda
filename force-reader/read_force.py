import asyncio
from bleak import BleakClient, BleakScanner

# These must match the board firmware (main.cpp).
NAME = "StretchPanda"
FORCE_UUID = "abcdef01-1234-5678-1234-56789abcdef0"


def show_force(sender, data):
    print(data.decode(), "lb")


async def main():
    print("Scanning...")
    device = await BleakScanner.find_device_by_name(NAME, timeout=15)
    if device is None:
        print("StretchPanda not found")
        return
    async with BleakClient(device) as client:
        print("Connected. Press Ctrl + C to stop.")
        await client.start_notify(FORCE_UUID, show_force)
        while client.is_connected:
            await asyncio.sleep(1)
    print("Disconnected")


try:
    asyncio.run(main())
except KeyboardInterrupt:
    print("Stopped")
