import WidgetKit
import SwiftUI

/// Estensione di Vastity: solo l'attività in tempo reale (Dynamic Island e schermata di blocco).
@main
struct VastityLiveActivityBundle: WidgetBundle {
    var body: some Widget {
        VastityLiveActivityWidget()
    }
}
