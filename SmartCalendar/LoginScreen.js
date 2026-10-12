import React from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';

export default function LoginScreen({ onSkip, onSignUp }) {
  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.container}>
        {/* App title */}
        <Text style={styles.title}>Smart Calendar</Text>

        {/* Login heading */}
        <Text style={styles.subtitle}>Login to your Account</Text>

        {/* Email input */}
        <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#777"
        />

        {/* Password input */}
        <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#777"
            secureTextEntry
        />

        {/* Sign in placeholder button */}
        <Pressable style={styles.signInButton}>
            <Text style={styles.signInText}>Sign In</Text>
        </Pressable>

        {/* Google login placeholder */}
        <Text style={styles.orText}>or sign in with</Text>

        <Pressable style={styles.googleButton}>
            <Text style={styles.googleText}>G</Text>
        </Pressable>

        {/* Temporary skip button */}
        <Pressable onPress={onSkip}>
            <Text style={styles.skipText}>Skip for now</Text>
        </Pressable>

        {/* Sign Up navigation */}
        <Pressable
          onPress={onSignUp}
          style={{ alignItems: 'center', marginTop: 18 }}
        >
          <Text style={{ fontSize: 15, color: '#333' }}>
            Don't have an account?{' '}
            <Text
              style={{
                fontWeight: '700',
                textDecorationLine: 'underline',
              }}
            >
              Sign Up
            </Text>
          </Text>
        </Pressable>
        </View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  // Main screen
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    paddingHorizontal: 35,
  },

  // App name
  title: {
    fontSize: 34,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 15,
  },

  // Login text
  subtitle: {
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 30,
  },

  // Email and password boxes
  input: {
    borderWidth: 1,
    borderColor: '#222',
    backgroundColor: '#eeeeee',
    padding: 15,
    fontSize: 16,
    marginBottom: 12,
  },

  // Sign in button
  signInButton: {
    borderWidth: 1,
    borderColor: '#222',
    borderRadius: 25,
    padding: 14,
    alignItems: 'center',
    marginTop: 10,
  },

  signInText: {
    fontSize: 18,
    fontWeight: '600',
  },

  // Divider text
  orText: {
    textAlign: 'center',
    marginTop: 30,
    marginBottom: 15,
    fontSize: 16,
  },

  // Google placeholder button
  googleButton: {
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: '#222',
    borderRadius: 10,
    width: 55,
    height: 55,
    justifyContent: 'center',
    alignItems: 'center',
  },

  googleText: {
    fontSize: 28,
    fontWeight: 'bold',
  },

  // Temporary skip
  skipText: {
    textAlign: 'center',
    marginTop: 30,
    fontSize: 16,
    textDecorationLine: 'underline',
  },
});