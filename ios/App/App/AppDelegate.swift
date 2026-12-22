import UIKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    // Push notifications: hand the phone's token to the Capacitor push plugin.
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}


// MARK: - App intro: the TESSA letter wave, drawn natively from the very first frame

/// Shows the TESSA logo centred (300 pt wide) on white. The left underline glides up to the
/// first S, then the letter wave starts (T-E-S-S-A lift and dim one after another). When the
/// shop has drawn its first page (and at least one wave played)
/// it fades into the shop. Set as the main view controller in Main.storyboard.
class TessaBridgeViewController: CAPBridgeViewController {
    private var intro: UIView?
    private var introStarted = CACurrentMediaTime()

    // Logo paths in the SVG's units (viewBox 268 x 102, drawn with translate(0,102) scale(0.1,-0.1)).
    // Order: S, S, T, E, A, left underline, right underline (same as src/features/studio/logo.ts).
    private static let logoPaths = [
        "M1139 963 c-88 -45 -119 -116 -86 -196 8 -18 53 -81 102 -142 157 -197 211 -298 201 -373 -8 -58 -49 -128 -89 -152 -42 -26 -105 -34 -163 -22 -27 6 -51 9 -53 6 -2 -2 18 -14 45 -26 72 -33 172 -31 240 4 96 50 144 128 144 233 0 51 -6 75 -35 131 -34 69 -53 94 -197 263 -88 104 -111 156 -87 200 8 14 27 32 43 39 40 20 111 -8 138 -54 11 -19 26 -34 34 -34 8 0 14 -8 14 -17 0 -10 3 -28 6 -40 5 -18 1 -25 -20 -33 -17 -6 -26 -17 -26 -32 0 -13 -3 -33 -6 -45 -10 -36 13 -27 45 18 55 76 60 182 9 236 -61 67 -168 81 -259 36z",
        "M1605 967 c-71 -34 -97 -66 -103 -125 -6 -63 7 -88 118 -227 99 -124 172 -240 190 -301 10 -34 10 -50 -4 -97 -34 -117 -136 -170 -259 -136 -56 15 -55 5 0 -22 67 -32 181 -33 239 -2 65 34 100 69 128 125 60 121 12 263 -147 435 l-54 57 -47 -14 c-52 -14 -54 -13 -85 43 -19 34 -20 40 -7 59 11 15 12 27 5 45 -5 13 -6 35 -3 49 7 27 58 74 80 74 8 0 19 11 24 25 12 31 51 33 97 5 41 -25 57 -54 40 -72 -15 -16 -18 -240 -2 -235 5 2 23 25 39 51 37 59 47 146 22 194 -43 82 -174 116 -271 69z",
        "M83 950 c-26 -11 -31 -45 -7 -54 9 -3 41 -6 73 -6 31 0 62 -5 69 -12 9 -9 12 -95 12 -323 0 -230 4 -316 13 -335 31 -61 125 -60 146 2 7 20 11 146 11 344 l0 314 23 5 c12 3 46 6 76 7 59 3 87 26 63 50 -16 16 -444 23 -479 8z",
        "M663 953 c-13 -2 -32 -16 -43 -30 -19 -25 -20 -40 -20 -349 0 -342 3 -363 47 -383 37 -17 337 -15 352 3 26 31 3 43 -90 48 -126 6 -132 13 -137 156 -5 138 -2 142 109 142 62 0 81 3 85 15 13 32 -15 45 -95 45 -47 0 -82 5 -89 12 -15 15 -17 245 -2 268 7 11 34 16 97 20 79 4 88 7 88 25 0 12 -9 22 -25 26 -27 8 -241 9 -277 2z",
        "M2253 948 c-10 -13 -32 -74 -184 -511 -63 -183 -79 -241 -70 -250 19 -19 44 5 66 65 32 88 33 88 151 88 68 0 106 -4 111 -12 4 -7 19 -39 33 -72 31 -76 61 -94 115 -72 39 17 60 56 50 95 -10 38 -211 622 -226 654 -13 29 -31 35 -46 15z m11 -429 c16 -47 27 -93 23 -102 -9 -23 -145 -25 -153 -2 -6 15 5 59 38 143 17 43 25 52 42 50 17 -2 27 -21 50 -89z",
        "M60 95 c0 -13 56 -15 456 -15 360 0 455 3 452 12 -4 10 -106 14 -456 16 -398 2 -452 0 -452 -13z",
        "M1917 103 c-4 -3 -7 -10 -7 -15 0 -4 140 -8 311 -8 244 0 310 3 307 13 -4 9 -75 13 -305 15 -164 1 -302 -1 -306 -5z"
    ]

    override func viewDidLoad() {
        super.viewDidLoad()
        showIntro()
    }

    private func showIntro() {
        let overlay = UIView(frame: view.bounds)
        overlay.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        overlay.backgroundColor = .white
        overlay.isUserInteractionEnabled = true

        let width: CGFloat = 300, scale = width / 268, height = 102 * scale
        let logo = UIView(frame: CGRect(x: 0, y: 0, width: width, height: height))
        logo.translatesAutoresizingMaskIntoConstraints = false
        overlay.addSubview(logo)
        NSLayoutConstraint.activate([
            logo.widthAnchor.constraint(equalToConstant: width),
            logo.heightAnchor.constraint(equalToConstant: height),
            logo.centerXAnchor.constraint(equalTo: overlay.centerXAnchor),
            logo.centerYAnchor.constraint(equalTo: overlay.centerYAnchor),
        ])

        var toLogo = CGAffineTransform(a: 0.1 * scale, b: 0, c: 0, d: -0.1 * scale, tx: 0, ty: 102 * scale)
        let now = CACurrentMediaTime()
        let cycle: CFTimeInterval = 1.25
        // 1) After a short beat (iOS is still fading the launch screen out) the left underline glides
        //    from the left up to the first S, while the letters deepen from grey to black.
        // 2) As it arrives the letter wave starts; the right underline glides in under the A.
        // 3) From then on letters and lines loop.
        let lineStart = now + 0.2
        let lineDraw: CFTimeInterval = 0.6
        let waveStart = lineStart + lineDraw
        let letterDelay: [Int: CFTimeInterval] = [2: 0, 3: 0.1, 0: 0.2, 1: 0.3, 4: 0.4]
        let lineDelay: [Int: CFTimeInterval] = [5: 0.1, 6: 0.3]
        let drawBegin: [Int: CFTimeInterval] = [5: lineStart, 6: waveStart + 0.3]
        let glide = CAMediaTimingFunction(controlPoints: 0.45, 0, 0.25, 1)

        let letters = CALayer()
        letters.frame = logo.bounds
        logo.layer.addSublayer(letters)
        let deepen = CABasicAnimation(keyPath: "opacity")
        deepen.fromValue = 0.35; deepen.toValue = 1
        deepen.beginTime = lineStart; deepen.duration = lineDraw
        deepen.timingFunction = glide
        deepen.fillMode = .backwards
        letters.add(deepen, forKey: "deepen")

        for (i, d) in Self.logoPaths.enumerated() {
            guard let raw = Self.parse(d), let path = raw.copy(using: &toLogo) else { continue }
            let box = path.boundingBoxOfPath
            var toLocal = CGAffineTransform(translationX: -box.minX, y: -box.minY)
            let shape = CAShapeLayer()
            shape.path = path.copy(using: &toLocal)
            shape.fillColor = UIColor.black.cgColor
            if lineDelay[i] != nil {
                shape.anchorPoint = CGPoint(x: 0, y: 0.5)
            }
            shape.bounds = CGRect(origin: .zero, size: box.size)
            shape.position = CGPoint(x: box.minX + shape.anchorPoint.x * box.width, y: box.midY)
            (letterDelay[i] != nil ? letters : logo.layer).addSublayer(shape)

            if let delay = letterDelay[i] {
                let lift = CAKeyframeAnimation(keyPath: "transform.translation.y")
                lift.values = [0, -60 * 0.1 * scale, 0, 0]
                let dim = CAKeyframeAnimation(keyPath: "opacity")
                dim.values = [1, 0.35, 1, 1]
                for a in [lift, dim] {
                    a.keyTimes = [0, 0.176, 0.432, 1]
                    a.timingFunctions = [CAMediaTimingFunction(name: .easeInEaseOut), CAMediaTimingFunction(name: .easeInEaseOut), CAMediaTimingFunction(name: .linear)]
                    a.duration = cycle; a.repeatCount = .infinity; a.beginTime = waveStart + delay
                    a.fillMode = .backwards
                    shape.add(a, forKey: a.keyPath)
                }
            } else if let delay = lineDelay[i], let begin = drawBegin[i] {
                let draw = CABasicAnimation(keyPath: "transform.scale.x")
                draw.fromValue = 0.001; draw.toValue = 1
                draw.beginTime = begin; draw.duration = lineDraw
                draw.timingFunction = glide
                draw.fillMode = .backwards
                shape.add(draw, forKey: "draw")

                // The loop joins one wave later, so a freshly drawn line rests first.
                let sweep = CAKeyframeAnimation(keyPath: "transform.scale.x")
                sweep.values = [1, 0.15, 1, 1]
                sweep.keyTimes = [0, 0.24, 0.6, 1]
                sweep.timingFunctions = [CAMediaTimingFunction(name: .easeInEaseOut), CAMediaTimingFunction(name: .easeInEaseOut), CAMediaTimingFunction(name: .linear)]
                sweep.duration = cycle; sweep.repeatCount = .infinity; sweep.beginTime = waveStart + cycle + delay
                shape.add(sweep, forKey: "sweep")
            }
        }

        view.addSubview(overlay)
        intro = overlay
        introStarted = now
        checkShopReady()
    }

    /// Fades the intro once the shop has drawn (its loader is gone) and one wave has played; 8 s at most.
    private func checkShopReady() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [weak self] in
            guard let self = self, self.intro != nil else { return }
            let elapsed = CACurrentMediaTime() - self.introStarted
            if elapsed > 8 { self.hideIntro(); return }
            guard elapsed > 1.5, let web = self.webView else { self.checkShopReady(); return }
            web.evaluateJavaScript("!!document.querySelector('#root *') && !document.getElementById('loading-screen')") { result, _ in
                if (result as? Bool) == true {
                    // Let the first page finish painting, so the fade itself doesn't stutter.
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak self] in self?.hideIntro() }
                } else { self.checkShopReady() }
            }
        }
    }

    private func hideIntro() {
        guard let overlay = intro else { return }
        intro = nil
        UIView.animate(withDuration: 0.3, delay: 0, options: [.curveEaseOut], animations: { overlay.alpha = 0 }, completion: { _ in overlay.removeFromSuperview() })
    }

    /// Reads the logo's SVG path data (commands M, m, l, c, z with implicit repeats).
    private static func parse(_ d: String) -> CGPath? {
        let path = CGMutablePath()
        var nums: [CGFloat] = []
        var cmd: Character = " "
        var cur = CGPoint.zero, start = CGPoint.zero
        func flush() {
            var i = 0
            switch cmd {
            case "M", "m":
                var first = true
                while i + 1 < nums.count {
                    let p = cmd == "M" ? CGPoint(x: nums[i], y: nums[i + 1]) : CGPoint(x: cur.x + nums[i], y: cur.y + nums[i + 1])
                    if first { path.move(to: p); start = p; first = false } else { path.addLine(to: p) }
                    cur = p; i += 2
                }
            case "l", "L":
                while i + 1 < nums.count {
                    let p = cmd == "L" ? CGPoint(x: nums[i], y: nums[i + 1]) : CGPoint(x: cur.x + nums[i], y: cur.y + nums[i + 1])
                    path.addLine(to: p); cur = p; i += 2
                }
            case "c", "C":
                while i + 5 < nums.count {
                    let o = cmd == "c" ? cur : .zero
                    let c1 = CGPoint(x: o.x + nums[i], y: o.y + nums[i + 1])
                    let c2 = CGPoint(x: o.x + nums[i + 2], y: o.y + nums[i + 3])
                    let p = CGPoint(x: o.x + nums[i + 4], y: o.y + nums[i + 5])
                    path.addCurve(to: p, control1: c1, control2: c2); cur = p; i += 6
                }
            case "z", "Z":
                path.closeSubpath(); cur = start
            default: break
            }
            nums.removeAll()
        }
        var token = ""
        func endNumber() { if let v = Double(token) { nums.append(CGFloat(v)) }; token = "" }
        for ch in d {
            if ch.isLetter && ch != "e" {
                endNumber(); flush(); cmd = ch
                if ch == "z" || ch == "Z" { flush() }
            } else if ch == "-" {
                endNumber(); token = "-"
            } else if ch == " " || ch == "," || ch == "\n" {
                endNumber()
            } else {
                token.append(ch)
            }
        }
        endNumber(); flush()
        return path
    }
}
