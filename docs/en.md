# Nice G.O.

Nice G.O. garage doors: open, close, status, lighting

This integration connects Gladys to the **Nice G.O. cloud**, the service behind the Nice G.O. app. It reads and controls the garage doors of your account. It works through the Internet: there is no local connection.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Nice G.O.** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

- **E-mail** and **Password**: those of your Nice G.O. account (the one you use in the Nice G.O. app). The password is only used to sign in and is never written in the logs.
- **Refresh interval (s)**: how often the doors are read from the cloud (60 s minimum, 60 by default).

Save, then use **Test the connection**: the message tells you how many garage doors were found, or why the sign-in failed.

## Usage

Open **Discovery** and add the garage doors found in your account. Each door becomes a Gladys device with:

- **Door**: open (1) / closed (0). A door that is opening or closing counts as open (it is no longer closed). Sending a value opens or closes the door.
- **Light**: the light of the door, when it has one.

States are refreshed on the interval you chose, and a few seconds after each command.

## Scenes and dashboards

**Triggers**

- _Garage door state changed_: a door is opening, open, closing or closed. Filter on the door and on the new state; variables: door name, new state, previous state.
- _Garage door online or offline_: a door lost or regained its connection to the cloud.

**Actions**

- _Open a garage door_, _Close a garage door_ and _Garage door light_ (on / off). Each returns `sent`.
- _Read a garage door status_: returns `status` (open, closed, opening, closing), `light` and `online` for the next actions of the scene.

**Dashboard widget** _Garage door_: pick a door; it shows the state, the connection, the live light, and the buttons to open (with a confirmation), close and switch the light.

## Limits

The Nice G.O. cloud is not a public API: Nice may change it without notice. Commands go through the Internet, so they stop working when your connection or the cloud is down.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-nice-g-o/issues).
