package no.akkofakko.app;

import android.view.View;

import com.journeyapps.barcodescanner.CaptureActivity;
import com.journeyapps.barcodescanner.DecoratedBarcodeView;

/**
 * The camera screen that reads a barcode or product QR code.
 *
 * It is the library's capture activity with our own layout: the live preview
 * and viewfinder, a large hint, and a large Cancel button. The decoder runs on
 * every preview frame, so nothing is pressed to take a picture — the first
 * readable code finishes the screen and its raw text goes back to the page
 * through MainActivity.
 */
public class ScanActivity extends CaptureActivity {

    @Override
    protected DecoratedBarcodeView initializeContent() {
        setContentView(R.layout.scan_capture);
        DecoratedBarcodeView view = findViewById(R.id.zxing_barcode_scanner);
        View cancel = findViewById(R.id.scan_cancel);
        if (cancel != null) {
            cancel.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    finish();
                }
            });
        }
        if (view != null) {
            /* The library's own status line would sit behind our panel; the
               hint below the preview says the same thing, larger. */
            view.setStatusText("");
        }
        return view;
    }
}
