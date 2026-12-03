import Foundation
import MapKit
import CoreLocation
import Capacitor

/// Ricerca di luoghi e indirizzi con Apple Maps (MKLocalSearch) e nome reale di un punto GPS
/// (CLGeocoder). Nessuna chiave: è il servizio di sistema di iOS.
@objc(PlacesPlugin)
public class PlacesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PlacesPlugin"
    public let jsName = "Places"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "search", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reverse", returnType: CAPPluginReturnPromise),
    ]

    private let geocoder = CLGeocoder()

    private func describe(_ p: CLPlacemark, name: String?) -> [String: Any] {
        let street = [p.thoroughfare, p.subThoroughfare].compactMap { $0 }.joined(separator: " ")
        let title = name ?? p.name ?? p.locality ?? p.administrativeArea ?? p.country ?? ""
        var parts: [String] = []
        for s in [street, p.locality ?? "", p.administrativeArea ?? "", p.country ?? ""] where !s.isEmpty && s != title && !parts.contains(s) {
            parts.append(s)
        }
        var out: [String: Any] = [
            "name": title,
            "detail": parts.joined(separator: ", "),
            "lat": p.location?.coordinate.latitude ?? 0,
            "lon": p.location?.coordinate.longitude ?? 0,
        ]
        if let tz = p.timeZone?.identifier { out["tz"] = tz }
        return out
    }

    @objc func search(_ call: CAPPluginCall) {
        guard let query = call.getString("query"), !query.isEmpty else { call.resolve(["results": []]); return }
        let req = MKLocalSearch.Request()
        req.naturalLanguageQuery = query
        if #available(iOS 13.0, *) { req.resultTypes = [.address, .pointOfInterest] }
        MKLocalSearch(request: req).start { [weak self] resp, _ in
            guard let self = self else { return }
            let items = resp?.mapItems ?? []
            let results = items.prefix(8).map { self.describe($0.placemark, name: $0.name) }
            call.resolve(["results": Array(results)])
        }
    }

    @objc func reverse(_ call: CAPPluginCall) {
        guard let lat = call.getDouble("lat"), let lon = call.getDouble("lon") else { call.reject("coordinate mancanti"); return }
        let loc = CLLocation(latitude: lat, longitude: lon)
        geocoder.reverseGeocodeLocation(loc) { [weak self] marks, err in
            guard let self = self else { return }
            guard let p = marks?.first else { call.reject(err?.localizedDescription ?? "nessun luogo"); return }
            // per un punto GPS conta il centro abitato, non la via
            var d = self.describe(p, name: p.locality ?? p.subAdministrativeArea ?? p.name)
            d["detail"] = [p.administrativeArea, p.country].compactMap { $0 }.joined(separator: ", ")
            d["lat"] = lat; d["lon"] = lon
            call.resolve(d)
        }
    }
}
