import 'dart:convert';
import 'package:http/http.dart' as http;

class CustomerApiClient {
  final String baseUrl;
  String? accessToken;

  CustomerApiClient({this.baseUrl = 'http://10.0.2.2:4000'});

  Future<bool> requestOtp(String phone) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/v1/customer-portal/otp/request'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'phone': phone}),
    );
    return res.statusCode >= 200 && res.statusCode < 300;
  }

  Future<bool> verifyOtp(String phone, String otpCode) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/v1/customer-portal/otp/verify'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'phone': phone, 'otpCode': otpCode}),
    );
    if (res.statusCode >= 200 && res.statusCode < 300) {
      final data = jsonDecode(res.body);
      accessToken = data['accessToken'];
      return true;
    }
    return false;
  }

  Future<Map<String, dynamic>?> getDashboard() async {
    if (accessToken == null) return null;
    final res = await http.get(
      Uri.parse('$baseUrl/api/v1/customer-portal/dashboard'),
      headers: {'Authorization': 'Bearer $accessToken'},
    );
    if (res.statusCode == 200) {
      return jsonDecode(res.body) as Map<String, dynamic>;
    }
    return null;
  }
}
