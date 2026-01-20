# =============================================
# GD&T ANALYZER - GOOGLE COLAB BACKEND
# =============================================
# Paste this entire code into a new Google Colab notebook

# Step 1: Install dependencies
print("📦 Installing dependencies...")
!pip install ultralytics transformers torch pillow accelerate gradio -q
!pip install opencv-python -q

import cv2
import torch
import base64
import io
from PIL import Image
from ultralytics import YOLO
from transformers import Qwen2VLForConditionalGeneration, AutoTokenizer, AutoProcessor
import gradio as gr
from google.colab import drive
import os
import numpy as np

# Step 2: Mount Google Drive
print("💾 Mounting Google Drive...")
drive.mount('/content/drive')

# =============================================
# LOAD YOLO MODEL
# =============================================
print("🔍 Loading YOLO model...")

# Path to your custom YOLO model
YOLO_MODEL_PATH = "/content/drive/MyDrive/runs_kembali_YOLOv8/detect/yolov8n_engineering2/weights/best.pt"

if os.path.exists(YOLO_MODEL_PATH):
    yolo_model = YOLO(YOLO_MODEL_PATH)
    print("✅ Custom YOLO model loaded!")
else:
    print("⚠️ Custom model not found, using default YOLO...")
    yolo_model = YOLO("yolov8n.pt")

# =============================================
# LOAD QWEN MODEL
# =============================================
print("🤖 Loading Qwen model...")

model_name = "Qwen/Qwen2-VL-2B-Instruct"

try:
    tokenizer = AutoTokenizer.from_pretrained(model_name, trust_remote_code=True)
    processor = AutoProcessor.from_pretrained(model_name, trust_remote_code=True)
    
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token
    
    model = Qwen2VLForConditionalGeneration.from_pretrained(
        model_name,
        torch_dtype=torch.float16,
        device_map="auto",
        trust_remote_code=True
    )
    print("✅ Qwen model loaded successfully!")
except Exception as e:
    print(f"❌ Error loading Qwen: {e}")
    model = None

# =============================================
# HELPER FUNCTIONS
# =============================================

def preprocess_image(image, max_size=448):
    """Preprocess image for Qwen"""
    if isinstance(image, np.ndarray):
        image = Image.fromarray(image)
    
    if image.mode != 'RGB':
        image = image.convert('RGB')
    
    width, height = image.size
    if max(width, height) > max_size:
        ratio = max_size / max(width, height)
        new_width = int(width * ratio)
        new_height = int(height * ratio)
        image = image.resize((new_width, new_height), Image.Resampling.LANCZOS)
    
    return image

def run_yolo_detection(image, conf_threshold=0.1):
    """Run YOLO detection on image"""
    print("🔍 Running YOLO detection...")
    
    # Convert PIL to numpy array for YOLO
    img_array = np.array(image)
    
    # Run detection
    results = yolo_model(img_array, conf=conf_threshold, imgsz=640)
    
    # Get annotated image
    if hasattr(results[0], 'plot'):
        detected_img = results[0].plot()
        detected_img_rgb = cv2.cvtColor(detected_img, cv2.COLOR_BGR2RGB)
    else:
        detected_img_rgb = img_array
    
    # Get detection summary
    detection_summary = ""
    has_detections = False
    
    if (hasattr(results[0], 'boxes') and 
        results[0].boxes is not None and 
        len(results[0].boxes) > 0):
        
        classes = results[0].boxes.cls
        confidences = results[0].boxes.conf
        
        detected_objects = []
        for cls, conf in zip(classes, confidences):
            class_name = yolo_model.names[int(cls)]
            detected_objects.append(f"{class_name} ({conf:.2f})")
        
        detection_summary = ", ".join(detected_objects)
        has_detections = True
        print(f"✅ Detected {len(detected_objects)} objects")
    else:
        detection_summary = "No objects detected - analyzing raw image"
        print("⚠️ No objects detected")
    
    return detected_img_rgb, detection_summary, has_detections

def analyze_with_qwen(image, detection_summary, has_detections):
    """Analyze image with Qwen model"""
    print("🤖 Analyzing with Qwen...")
    
    if model is None:
        return f"Qwen model not loaded. Detection info: {detection_summary}"
    
    try:
        # Preprocess image
        pil_image = preprocess_image(image)
        
        # Prepare prompt
        if has_detections:
            prompt = f"""
            Ini adalah engineering drawing dengan geometric dimensioning and tolerancing (GD&T).
            
            Hasil deteksi objek: {detection_summary}
            
            Tolong analisis:
            1. Jenis drawing dan komponennya
            2. Makna simbol-simbol GD&T yang terdeteksi
            3. Spesifikasi teknikal
            4. Interpretasi tolerance yang ada
            
            Berikan analisis teknikal yang detail.
            """
        else:
            prompt = """
            Ini adalah engineering drawing. Tolong analisis gambar ini sebagai engineering drawing 
            dengan geometric dimensioning and tolerancing (GD&T).
            
            Tolong berikan analisis tentang:
            1. Jenis drawing yang mungkin
            2. Elemen-elemen teknikal yang terlihat
            3. Kemungkinan fungsi dan spesifikasi
            4. Interpretasi umum sebagai drawing teknik
            """
        
        # Prepare messages
        messages = [
            {
                "role": "user",
                "content": [
                    {"type": "image", "image": pil_image},
                    {"type": "text", "text": prompt}
                ]
            }
        ]
        
        # Apply chat template
        text = processor.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        
        # Process inputs
        inputs = processor(
            text=[text],
            images=[pil_image],
            return_tensors="pt",
            padding=True
        )
        
        # Generate response
        generated_ids = model.generate(
            **inputs.to(model.device),
            max_new_tokens=500,
            do_sample=False
        )
        
        # Decode response
        generated_ids = generated_ids[:, inputs['input_ids'].shape[1]:]
        response = tokenizer.decode(generated_ids[0], skip_special_tokens=True)
        
        return response
        
    except Exception as e:
        print(f"❌ Qwen analysis error: {e}")
        return f"Analysis completed. Detection info: {detection_summary}"

# =============================================
# MAIN ANALYSIS FUNCTION
# =============================================

def analyze_engineering_drawing(image):
    """Main function to analyze engineering drawing"""
    try:
        # Step 1: YOLO Detection
        detected_img, detection_summary, has_detections = run_yolo_detection(image)
        
        # Step 2: Qwen Analysis
        qwen_analysis = analyze_with_qwen(image, detection_summary, has_detections)
        
        # Step 3: Convert detected image to base64 for JSON response
        pil_detected = Image.fromarray(detected_img)
        buffered = io.BytesIO()
        pil_detected.save(buffered, format="JPEG")
        img_base64 = base64.b64encode(buffered.getvalue()).decode()
        
        # Return results
        return {
            "detection_summary": detection_summary,
            "analysis": qwen_analysis,
            "detected_image": img_base64,
            "status": "success"
        }
        
    except Exception as e:
        return {
            "detection_summary": "",
            "analysis": f"Error: {str(e)}",
            "detected_image": "",
            "status": "error"
        }

# =============================================
# GRADIO INTERFACE
# =============================================

print("🚀 Creating Gradio interface...")

def gradio_analyze(image):
    """Wrapper function for Gradio"""
    result = analyze_engineering_drawing(image)
    
    # Convert base64 back to image for Gradio display
    if result["detected_image"]:
        img_data = base64.b64decode(result["detected_image"])
        detected_pil = Image.open(io.BytesIO(img_data))
    else:
        detected_pil = image
    
    return (
        result["detection_summary"],
        result["analysis"],
        detected_pil
    )

# Create Gradio interface
demo = gr.Interface(
    fn=gradio_analyze,
    inputs=gr.Image(type="pil", label="Upload Engineering Drawing"),
    outputs=[
        gr.Textbox(label="Detection Summary", lines=3),
        gr.Textbox(label="Technical Analysis", lines=10),
        gr.Image(label="Annotated Drawing")
    ],
    title="🔧 GD&T Engineering Drawing Analyzer",
    description="Upload an engineering drawing to analyze GD&T symbols and technical specifications",
    examples=[
        ["/content/drive/MyDrive/DATASETS/GDnT306_adjust/test/images/GDnT-img_226_out.png"]
    ] if os.path.exists("/content/drive/MyDrive/DATASETS/GDnT306_adjust/test/images/GDnT-img_226_out.png") else None
)

# Launch with public link
print("✅ Launching Gradio interface...")
print("🌐 Copy the public URL and paste it in the frontend settings!")
demo.launch(share=True, debug=True)

# The public URL will be displayed below - copy it and use it in the frontend!