import { getLastLocation } from "./shipmentStages";

const stop = (location, status, arrivedAt = null, departedAt = null) => ({ location, status, arrivedAt, departedAt });

test("no location until one is reported", () => {
  expect(getLastLocation({})).toBeNull();
  expect(getLastLocation({ stops: [stop("Berlin", "upcoming")], trackingEvents: [{ type: "status", location: "Oslo" }] })).toBeNull();
});

test("the newest report wins, whether a stop or an update", () => {
  const stops = [stop("Berlin", "arrived", "2027-01-02T10:00:00Z")];
  const update = (time) => [{ type: "update", location: "Hamburg", time }];
  expect(getLastLocation({ stops, trackingEvents: update("2027-01-01T10:00:00Z") }).place).toBe("Berlin");
  expect(getLastLocation({ stops, trackingEvents: update("2027-01-03T10:00:00Z") }).place).toBe("Hamburg");
});

test("a departed stop points to the next stop, or the destination", () => {
  const left = stop("Berlin", "departed", "2027-01-02T10:00:00Z", "2027-01-02T12:00:00Z");
  expect(getLastLocation({ to: "Rome", stops: [left, stop("Milan", "upcoming")] })).toMatchObject({ place: "Berlin", departed: true, next: "Milan" });
  expect(getLastLocation({ to: "Rome", stops: [left] }).next).toBe("Rome");
});
