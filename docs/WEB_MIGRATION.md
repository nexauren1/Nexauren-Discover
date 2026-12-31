# HTML/CSS/JavaScript migration notes

The browser implementation lives in site/ and uses the modular Firebase JavaScript SDK. GitHub Actions generates site/js/firebase-config.js from repository variables before deployment. Do not store Firebase Admin credentials in this file.

The web implementation carries over the public discovery feed, category filters, paginated Firestore reads, search, detail view, save/unsave, Firebase email/password and Google sign-in, account sync, email confirmation, creator profile setup, creator drafts and submission, and admin review guarded by the trusted Firebase admin custom claim.

Android is currently a Kotlin host for the same responsive frontend. It is not yet a fully native Compose screen implementation. Google sign-in inside an Android WebView must be tested separately; Google's embedded-browser restrictions may require a native Android sign-in flow.
