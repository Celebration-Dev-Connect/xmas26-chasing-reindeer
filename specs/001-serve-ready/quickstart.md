# Quickstart: check Serve Ready works

## Run locally

One terminal:

```sh
npm install        # first time only
./launchpad dev    # http://localhost:8080
```

Planning Center is mocked from `pco-data/`. After editing those files, run `./launchpad test`, and
restart the app. To start the training data over, stop the app and delete `.data/`.

## Demo walk-through (under 3 minutes)

Seed data provides a Film team lead, a volunteer one step short of Camera 3 Bronze with a sealed
Audio Bronze card waiting, all five Camera 3 tiers, a shared yearly safety step and one expired
completion. See [data-model.md](data-model.md) and
[contracts/http.md](contracts/http.md).

1. Sign in as the lead; assign the volunteer the Silver path. (Once the path builder exists, edit a
   Camera 3 step too.)
2. Sign off the volunteer's last Bronze step.
3. Sign in as the volunteer (private window). Both positions show "In training"; open the waiting
   rewards and expect XP, awards and the two Bronze cards.
4. Check in; a second try the same week gives nothing. If an extra is a frame, put it on the card.
5. Share the card; open the link signed out; turn sharing off and expect 404.
6. As a leader from another team, look the volunteer up: status visible, no sign-off buttons.
7. View the person with the expired step: Needs Refresher and a faded card; public card normal.
