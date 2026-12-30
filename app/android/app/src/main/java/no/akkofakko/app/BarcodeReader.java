package no.akkofakko.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.ReaderException;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;

import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Reads a barcode or QR-style code from a camera photo or a live preview frame.
 *
 * The retail linear code is tried first, then QR, Data Matrix and Aztec codes,
 * so a product QR label works when there is no visible EAN. The raw payload is
 * returned as text; the page parses plain numbers, GS1 element strings and GS1
 * Digital Link URLs into a product number and ignores plain web links.
 *
 * It runs on the WebView's Java bridge thread, so it may be slow without
 * blocking the interface.
 */
public final class BarcodeReader {
    private static final int MAX_EDGE = 2048;
    private static final List<BarcodeFormat> LINEAR = Arrays.asList(
            BarcodeFormat.EAN_13, BarcodeFormat.EAN_8,
            BarcodeFormat.UPC_A, BarcodeFormat.UPC_E);
    private static final List<BarcodeFormat> MATRIX = Arrays.asList(
            BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX, BarcodeFormat.AZTEC);

    private BarcodeReader() { }

    public static String decodeFile(File file) {
        if (file == null || !file.exists()) return "";
        Bitmap bitmap = decodeScaled(file);
        if (bitmap == null) return "";
        Bitmap oriented = orient(bitmap, file);
        try {
            return decodeBitmap(oriented);
        } finally {
            if (oriented != null && !oriented.isRecycled()) oriented.recycle();
        }
    }

    /** Decodes one frame sent from the live camera preview as JPEG bytes. */
    public static String decodeBytes(byte[] bytes) {
        if (bytes == null || bytes.length == 0) return "";
        Bitmap bitmap = null;
        try {
            bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (bitmap == null) return "";
            return decodeBitmap(bitmap);
        } catch (Throwable t) {
            return "";
        } finally {
            if (bitmap != null && !bitmap.isRecycled()) bitmap.recycle();
        }
    }

    private static String decodeBitmap(Bitmap bitmap) {
        if (bitmap == null) return "";
        String text = tryDecode(bitmap);
        if (text.isEmpty()) {
            Bitmap rotated = rotate90(bitmap);
            if (rotated != null) {
                try {
                    text = tryDecode(rotated);
                } finally {
                    rotated.recycle();
                }
            }
        }
        return text;
    }

    private static Bitmap decodeScaled(File file) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(file.getAbsolutePath(), bounds);
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;
            int sample = 1;
            while (Math.max(bounds.outWidth / sample, bounds.outHeight / sample) > MAX_EDGE) {
                sample *= 2;
            }
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
            return BitmapFactory.decodeFile(file.getAbsolutePath(), opts);
        } catch (Throwable t) {
            return null;
        }
    }

    private static Bitmap orient(Bitmap bitmap, File file) {
        try {
            ExifInterface exif = new ExifInterface(file.getAbsolutePath());
            int orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL);
            Matrix matrix = new Matrix();
            switch (orientation) {
                case ExifInterface.ORIENTATION_ROTATE_90:
                    matrix.postRotate(90);
                    break;
                case ExifInterface.ORIENTATION_ROTATE_180:
                    matrix.postRotate(180);
                    break;
                case ExifInterface.ORIENTATION_ROTATE_270:
                    matrix.postRotate(270);
                    break;
                case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:
                    matrix.postScale(-1, 1);
                    break;
                case ExifInterface.ORIENTATION_FLIP_VERTICAL:
                    matrix.postScale(1, -1);
                    break;
                case ExifInterface.ORIENTATION_TRANSPOSE:
                    matrix.postRotate(90);
                    matrix.postScale(-1, 1);
                    break;
                case ExifInterface.ORIENTATION_TRANSVERSE:
                    matrix.postRotate(270);
                    matrix.postScale(-1, 1);
                    break;
                default:
                    return bitmap;
            }
            Bitmap out = Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(),
                    bitmap.getHeight(), matrix, true);
            if (out != bitmap) bitmap.recycle();
            return out;
        } catch (Throwable t) {
            return bitmap;
        }
    }

    private static Bitmap rotate90(Bitmap bitmap) {
        try {
            Matrix matrix = new Matrix();
            matrix.postRotate(90);
            return Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(),
                    matrix, true);
        } catch (Throwable t) {
            return null;
        }
    }

    private static String tryDecode(Bitmap bitmap) {
        int width = bitmap.getWidth();
        int height = bitmap.getHeight();
        int[] pixels = new int[width * height];
        bitmap.getPixels(pixels, 0, width, 0, 0, width, height);

        String text = tryFormats(pixels, width, height, LINEAR);
        if (!text.isEmpty()) return text;
        return tryFormats(pixels, width, height, MATRIX);
    }

    private static String tryFormats(int[] pixels, int width, int height,
                                     List<BarcodeFormat> formats) {
        Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, new ArrayList<>(formats));
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);

        MultiFormatReader reader = new MultiFormatReader();
        reader.setHints(hints);

        String text = decodeWith(pixels, width, height, false, reader);
        if (!text.isEmpty()) return text;
        text = decodeWith(pixels, width, height, true, reader);
        if (!text.isEmpty()) return text;

        /* Some labels print light bars on a dark background. */
        int[] inverted = new int[pixels.length];
        for (int i = 0; i < pixels.length; i++) inverted[i] = pixels[i] ^ 0x00FFFFFF;
        text = decodeWith(inverted, width, height, false, reader);
        if (!text.isEmpty()) return text;
        return decodeWith(inverted, width, height, true, reader);
    }

    private static String decodeWith(int[] pixels, int width, int height, boolean global,
                                     MultiFormatReader reader) {
        try {
            LuminanceSource source = new RGBLuminanceSource(width, height, pixels);
            BinaryBitmap binary = new BinaryBitmap(global
                    ? new GlobalHistogramBinarizer(source)
                    : new HybridBinarizer(source));
            Result result = reader.decodeWithState(binary);
            if (result == null) return "";
            String text = result.getText();
            if (text == null) return "";
            text = text.trim();
            if (text.isEmpty() || text.length() > 1024) return "";
            return text;
        } catch (ReaderException e) {
            return "";
        } catch (Throwable t) {
            return "";
        } finally {
            reader.reset();
        }
    }
}
