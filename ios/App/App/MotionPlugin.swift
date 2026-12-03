import UIKit
import CoreMotion
import Capacitor

/// Orientamento del telefono da Core Motion con riferimento al nord geografico (xTrueNorthZVertical):
/// iOS fonde giroscopio, accelerometro e bussola e corregge da solo la declinazione magnetica.
/// È molto più stabile degli eventi `deviceorientation` della WebView.
/// Ogni campione invia gli assi est, nord e alto espressi nel sistema di coordinate del telefono.
@objc(MotionPlugin)
public class MotionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MotionPlugin"
    public let jsName = "Motion"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    private let manager = CMMotionManager()
    private let queue = OperationQueue()
    /// Verso della matrice di Core Motion: true = riferimento → telefono (come nel campione pARk di Apple).
    /// Si verifica con la gravità appena il telefono è inclinato abbastanza da distinguere i due casi.
    private var refToDevice = true
    private var decided = false
    private var lastSent: TimeInterval = 0

    @objc func start(_ call: CAPPluginCall) {
        guard manager.isDeviceMotionAvailable,
              CMMotionManager.availableAttitudeReferenceFrames().contains(.xTrueNorthZVertical) else {
            call.resolve(["ok": false]); return
        }
        if manager.isDeviceMotionActive { call.resolve(["ok": true]); return }
        queue.maxConcurrentOperationCount = 1
        manager.deviceMotionUpdateInterval = 1.0 / 60.0
        // iOS mostra da solo la schermata di calibrazione (movimento a 8) quando serve
        manager.showsDeviceMovementDisplay = true
        manager.startDeviceMotionUpdates(using: .xTrueNorthZVertical, to: queue) { [weak self] motion, _ in
            guard let self = self, let m = motion else { return }
            let now = m.timestamp
            if now - self.lastSent < 1.0 / 62.0 { return }
            self.lastSent = now
            let r = m.attitude.rotationMatrix
            let M: [[Double]] = [[r.m11, r.m12, r.m13], [r.m21, r.m22, r.m23], [r.m31, r.m32, r.m33]]
            let g = [m.gravity.x, m.gravity.y, m.gravity.z]
            // "alto" nel sistema del telefono secondo le due letture possibili della matrice
            let upA = [M[0][2], M[1][2], M[2][2]]   // colonna: riferimento → telefono
            let upB = [M[2][0], M[2][1], M[2][2]]   // riga: telefono → riferimento
            let dA = -(upA[0] * g[0] + upA[1] * g[1] + upA[2] * g[2])
            let dB = -(upB[0] * g[0] + upB[1] * g[1] + upB[2] * g[2])
            if !self.decided && abs(dA - dB) > 0.4 {
                self.refToDevice = dA > dB
                self.decided = true
            }
            func axis(_ i: Int) -> [Double] {
                self.refToDevice ? [M[0][i], M[1][i], M[2][i]] : [M[i][0], M[i][1], M[i][2]]
            }
            // riferimento di Core Motion: X = nord geografico, Y = ovest, Z = alto
            let north = axis(0), west = axis(1), up = axis(2)
            let east = [-west[0], -west[1], -west[2]]
            var cal = 2
            if #available(iOS 11.0, *) {
                switch m.magneticField.accuracy {
                case .uncalibrated: cal = -1
                case .low: cal = 0
                case .medium: cal = 1
                case .high: cal = 2
                @unknown default: cal = 1
                }
            }
            DispatchQueue.main.async {
                self.notifyListeners("motion", data: ["e": east, "n": north, "u": up, "cal": cal])
            }
        }
        call.resolve(["ok": true])
    }

    @objc func stop(_ call: CAPPluginCall) {
        if manager.isDeviceMotionActive { manager.stopDeviceMotionUpdates() }
        call.resolve()
    }
}
