import WidgetKit
import SwiftUI

/// Estensione di Vastity: l'attività in tempo reale (Dynamic Island e schermata di blocco) e il widget «Stanotte».
@main
struct VastityLiveActivityBundle: WidgetBundle {
    var body: some Widget {
        VastityLiveActivityWidget()
        VastityTonightWidget()
    }
}
